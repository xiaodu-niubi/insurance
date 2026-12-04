from fastapi import Depends, HTTPException, Request
from sqlalchemy.ext.asyncio import AsyncSession

from app.common.business import now
from app.infra.database import get_session
from app.modules.auth.models import User
from app.modules.auth.repository import AuthRepository
from app.modules.auth.security import COOKIE, token_hash


async def current_user(request: Request, session: AsyncSession = Depends(get_session)) -> User:
    """业务身份只由服务端会话决定，不读取客户端传入的用户 ID。"""
    token = request.cookies.get(COOKIE)
    if not token:
        raise HTTPException(401, "请先登录")
    user = await AuthRepository(session).authenticated(token_hash(token), now())
    if user is None:
        raise HTTPException(401, "登录已过期，请重新登录")
    return user
