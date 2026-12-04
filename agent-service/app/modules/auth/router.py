from fastapi import APIRouter, Depends, Request, Response
from sqlalchemy.ext.asyncio import AsyncSession

from app.infra.database import get_session
from app.core.config import settings
from app.modules.auth.dependencies import current_user
from app.modules.auth.models import User
from app.modules.auth.schemas import AuthResponse, Login, Registration
from app.modules.auth.security import COOKIE, COOKIE_PATH, LEGACY_COOKIE_PATH, SESSION_DAYS
from app.modules.auth.service import AuthService, user_response

router = APIRouter(prefix="/api/business/auth", tags=["传统业务 · 用户账户"])


def secure_cookie() -> bool:
    return settings.business.cookie_secure


def set_session_cookie(response: Response, token: str) -> None:
    response.delete_cookie(COOKIE, path=LEGACY_COOKIE_PATH)
    response.set_cookie(
        COOKIE, token, max_age=SESSION_DAYS * 86400, httponly=True,
        secure=secure_cookie(), samesite="lax", path=COOKIE_PATH,
    )


@router.post("/register", response_model=AuthResponse, status_code=201)
async def register(payload: Registration, request: Request,
                   response: Response, session: AsyncSession = Depends(get_session)):
    user, token = await AuthService(session).register(payload, request.cookies.get(COOKIE))
    set_session_cookie(response, token)
    return user_response(user)


@router.post("/login", response_model=AuthResponse)
async def login(payload: Login, request: Request, response: Response,
                session: AsyncSession = Depends(get_session)):
    user, token = await AuthService(session).login(payload, request.cookies.get(COOKIE))
    set_session_cookie(response, token)
    return user_response(user)


@router.get("/me", response_model=AuthResponse)
async def me(request: Request, response: Response, user: User = Depends(current_user)):
    # 升级旧会话 cookie 的路径；服务端原到期时间不变。
    set_session_cookie(response, request.cookies[COOKIE])
    return user_response(user)


@router.post("/logout", status_code=204)
async def logout(request: Request, response: Response, session: AsyncSession = Depends(get_session)):
    await AuthService(session).logout(request.cookies.get(COOKIE))
    response.delete_cookie(COOKIE, path=COOKIE_PATH, httponly=True, secure=secure_cookie(), samesite="lax")
    response.delete_cookie(COOKIE, path=LEGACY_COOKIE_PATH)
