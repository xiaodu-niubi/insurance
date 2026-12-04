"""从父子图 checkpoint 和工具 artifact 恢复可展示的会话信息。"""

from typing import Any

from langchain_core.messages import AIMessage, BaseMessage, HumanMessage, ToolMessage
from langgraph.graph.message import add_messages

from app.agents.schemas import AdditionalInfo, merge_additional_info, merge_info


def message_info(messages: list[BaseMessage]) -> dict[str, AdditionalInfo]:
    """把一轮工具查询的结果关联到随后可展示的 AI 回答。"""
    result: dict[str, AdditionalInfo] = {}
    pending: AdditionalInfo = {}
    for message in messages:
        if isinstance(message, HumanMessage):
            pending = {}
        elif isinstance(message, ToolMessage) and isinstance(message.artifact, dict):
            info = message.artifact.get("additional_info", {})
            if isinstance(info, dict):
                pending = merge_info(pending, info)
        elif isinstance(message, AIMessage) and not message.tool_calls and message.text:
            if message.id and pending:
                result[message.id] = pending
            pending = {}
    return result


def snapshot_history(snapshot) -> tuple[list[BaseMessage], dict[str, AdditionalInfo]]:
    """中断期间父节点还没返回，需要同时读取子图已持久化的消息。"""
    values = snapshot.values or {}
    messages = list(values.get("messages", []))
    info = dict(values.get("additional_info", {}))
    for task in getattr(snapshot, "tasks", ()):
        child = getattr(task, "state", None)
        if child is not None and hasattr(child, "values"):
            child_messages, child_info = snapshot_history(child)
            messages = add_messages(messages, child_messages)
            info = merge_additional_info(info, child_info)
    return messages, merge_additional_info(info, message_info(messages))


def pending_interrupts(snapshot) -> list[Any]:
    found = list(getattr(snapshot, "interrupts", ()) or ())
    for task in getattr(snapshot, "tasks", ()):
        found.extend(getattr(task, "interrupts", ()) or ())
        child = getattr(task, "state", None)
        if child is not None and hasattr(child, "values"):
            found.extend(pending_interrupts(child))
    unique = {}
    for item in found:
        unique[item.id] = item
    return list(unique.values())


def interrupt_payload(item) -> dict:
    return {**item.value, "id": item.id}
