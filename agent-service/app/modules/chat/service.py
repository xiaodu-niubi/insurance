import asyncio
from collections.abc import AsyncIterator
from contextlib import asynccontextmanager
from weakref import WeakValueDictionary

from fastapi import HTTPException
from fastapi.sse import ServerSentEvent
from langchain_core.messages import AIMessage, HumanMessage
from langgraph.graph.state import CompiledStateGraph
from langgraph.stream import CustomTransformer
from langgraph.types import Command
from sqlalchemy.ext.asyncio import AsyncSession

from app.agents.context import InsuranceAgentContext
from app.agents.history import interrupt_payload, pending_interrupts
from app.core.logging import get_logger
from app.modules.chat.schemas import ChatRequest
from app.modules.chat_thread.exceptions import ChatThreadNotFoundError
from app.modules.chat_thread.repository import ChatThreadRepository

logger = get_logger(__name__)
_run_locks: WeakValueDictionary = WeakValueDictionary()


class ChatService:
    def __init__(self, session: AsyncSession, agent: CompiledStateGraph):
        self.repository = ChatThreadRepository(session)
        self.agent = agent

    @asynccontextmanager
    async def prepare_stream(self, user_id: int, request: ChatRequest):
        """在发送 SSE 响应头前校验归属和确认状态，并串行处理同一会话。"""
        key = (asyncio.get_running_loop(), str(request.thread_id))
        lock = _run_locks.get(key)
        if lock is None:
            lock = asyncio.Lock()
            _run_locks[key] = lock
        if lock.locked():
            raise HTTPException(409, "当前会话正在处理请求，请等待完成后再试")
        async with lock:
            thread = await self.repository.find_owned(request.thread_id, user_id)
            if thread is None:
                raise ChatThreadNotFoundError
            config = {"configurable": {"thread_id": str(request.thread_id)}}
            snapshot = await self.agent.aget_state(config, subgraphs=True)
            interrupts = pending_interrupts(snapshot)
            if request.decision is not None:
                if len(interrupts) != 1:
                    raise HTTPException(409, "当前没有可确认的方案，请刷新会话后重试")
                decision = request.decision
                if decision.interrupt_id and decision.interrupt_id != interrupts[0].id:
                    raise HTTPException(409, "待确认方案已变化，请刷新会话后重新确认")
                graph_input = Command(resume={
                    interrupts[0].id: decision.model_dump(exclude={"interrupt_id"}),
                })
            else:
                if interrupts:
                    raise HTTPException(409, "请先确认方案，或选择继续调整")
                graph_input = {"messages": [HumanMessage(content=request.message)]}
            yield self._stream(graph_input, config, user_id)

    async def chat_stream(self, user_id: int, request: ChatRequest) -> AsyncIterator[ServerSentEvent]:
        async with self.prepare_stream(user_id, request) as stream:
            async for event in stream:
                yield event

    async def _stream(self, graph_input, config: dict, user_id: int) -> AsyncIterator[ServerSentEvent]:
        try:
            stream = await self.agent.astream_events(
                graph_input,
                config,
                context=InsuranceAgentContext(user_id=user_id),
                version="v3",
                transformers=[CustomTransformer],
                durability="sync",
            )
            # 客户端断开时关闭父子图的事件流，释放模型请求。
            async with stream:
                async for event in stream:
                    params = event.get("params", {})
                    if event.get("method") == "messages":
                        data, metadata = params["data"]
                        # 意图识别的结构化 JSON 属于内部数据，不展示给用户。
                        if metadata.get("langgraph_node") == "route" and not isinstance(data, AIMessage):
                            continue
                        if isinstance(data, AIMessage):
                            if not data.tool_calls and data.text:
                                yield ServerSentEvent(data=data.text, event="message")
                        elif isinstance(data, dict):
                            delta = data.get("delta", {})
                            if delta.get("type") in {None, "text-delta"} and delta.get("text"):
                                yield ServerSentEvent(data=delta["text"], event="message")
                    elif event.get("method") == "custom":
                        data = params.get("data")
                        if isinstance(data, dict) and data.get("type") == "additional_info":
                            yield ServerSentEvent(data=data["data"], event="additional_info")
                for item in await stream.interrupts():
                    yield ServerSentEvent(data=interrupt_payload(item), event="interrupt")
        except Exception:
            logger.exception("保险顾问执行失败")
            yield ServerSentEvent(data={"message": "顾问服务暂时不可用，请稍后重试"}, event="error")
            return
        yield ServerSentEvent(data="[DONE]", event="done")
