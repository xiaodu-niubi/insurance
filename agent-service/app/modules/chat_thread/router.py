from typing import Annotated

from fastapi import APIRouter, Request, Depends
from app.agents.provider import get_agent
from app.modules.auth.dependencies import current_user
from app.modules.auth.models import User
from sqlalchemy.ext.asyncio import AsyncSession

from app.infra.database import get_session
from .schemas import *
from .service import ChatThreadService

router = APIRouter(prefix="/api/v1/chat-threads", tags=["AI ·会话管理"])


async def get_service(request: Request, session: AsyncSession = Depends(get_session)):
    return ChatThreadService(session, agent=await get_agent(request.app))


@router.post("", response_model=ChatThreadResponse)
async def create_chat_thread(
        request: ChatThreadCreate,
        user: Annotated[User, Depends(current_user)],
        service: ChatThreadService = Depends(get_service),
):
    """创建会话"""

    return await service.add(user.id, request.title)


@router.get("", response_model=list[ChatThreadResponse])
async def list_chat_threads(
    user: Annotated[User, Depends(current_user)],
    service: ChatThreadService = Depends(get_service),
):
    """查询当前用户的会话列表"""

    return await service.list_by_user(user.id)


from uuid import UUID

@router.patch("/{thread_id}", response_model=ChatThreadResponse)
async def rename(
    thread_id: UUID,
    request: ChatThreadCreate,
    user: Annotated[User, Depends(current_user)],
    service: ChatThreadService = Depends(get_service),
):
    """重命名会话"""

    return await service.rename(thread_id, user.id, request.title)


from fastapi import Response, status


@router.delete(
    "/{thread_id}",
    status_code=status.HTTP_204_NO_CONTENT,
)
async def delete_chat_thread(
    thread_id: UUID,
    user: Annotated[User, Depends(current_user)],
    service: ChatThreadService = Depends(get_service),
) -> Response:
    """删除指定会话"""

    await service.delete(thread_id, user.id)
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.get("/{thread_id}/messages", response_model=ChatHistoryResponse)
async def get_chat_history(
    thread_id: UUID,
    user: Annotated[User, Depends(current_user)],
    service: ChatThreadService = Depends(get_service),
):
    """查询指定会话的历史消息"""

    return await service.get_history(thread_id, user.id)
