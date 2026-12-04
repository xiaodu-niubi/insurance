"""顾问按需初始化；AI 配置或服务故障不阻止商城启动。"""

import asyncio

from fastapi import HTTPException

from app.core.config import settings
from app.core.logging import get_logger

logger = get_logger(__name__)


async def get_agent(app):
    if getattr(app.state, "agent", None) is not None:
        return app.state.agent
    lock = getattr(app.state, "agent_lock", None)
    if lock is None:
        lock = app.state.agent_lock = asyncio.Lock()
    async with lock:
        if getattr(app.state, "agent", None) is not None:
            return app.state.agent
        if not settings.llm.api_key:
            raise HTTPException(503, "智能顾问尚未配置模型服务，其他商城功能可正常使用")
        try:
            from app.infra.checkpointer import init_checkpointer
            from app.agents.orchestrator import init_insurance_orchestrator
            checkpointer = await init_checkpointer()
            app.state.agent = await init_insurance_orchestrator(checkpointer)
        except Exception:
            logger.exception("初始化智能顾问失败")
            raise HTTPException(503, "智能顾问暂时不可用，请稍后重试") from None
        return app.state.agent
