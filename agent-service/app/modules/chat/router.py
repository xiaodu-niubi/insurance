from typing import Annotated
from collections.abc import AsyncIterator

from sqlalchemy.ext.asyncio import AsyncSession

from fastapi import APIRouter, Depends, Request
from app.agents.provider import get_agent
from app.modules.auth.dependencies import current_user
from app.modules.auth.models import User
from app.infra.database import get_session
from fastapi.sse import EventSourceResponse, ServerSentEvent
from .schemas import ChatRequest
from .service import ChatService

router = APIRouter(prefix="/api/v1/chat", tags=["AI ·聊天管理"])


async def get_chat_service(
    request: Request,
    session: AsyncSession = Depends(get_session)
):
    # 1.创建ChatService
    agent = await get_agent(request.app)
    return ChatService(session, agent)

async def prepare_chat(
    request: ChatRequest,
    user: Annotated[User, Depends(current_user)],
    service: ChatService = Depends(get_chat_service),
):
    async with service.prepare_stream(user.id, request) as stream:
        yield stream


@router.post("", response_class=EventSourceResponse)
async def chat(
    stream: Annotated[AsyncIterator[ServerSentEvent], Depends(prepare_chat)],
):
    async for sse in stream:
        yield sse
