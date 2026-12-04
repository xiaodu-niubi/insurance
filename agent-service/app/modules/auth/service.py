import secrets
from datetime import timedelta

from fastapi import HTTPException
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession
from starlette.concurrency import run_in_threadpool

from app.common.business import now
from app.modules.auth.models import User
from app.modules.auth.repository import AuthRepository
from app.modules.auth.schemas import AuthResponse, Login, Registration, UserResponse
from app.modules.auth.security import DUMMY_PASSWORD_HASH, SESSION_DAYS, password_hash, token_hash, verify_password


def user_response(user: User) -> AuthResponse:
    return AuthResponse(user=UserResponse(
        id=user.id, username=user.username, email=user.email,
        displayName=user.display_name or user.username,
    ))


class AuthService:
    def __init__(self, session: AsyncSession):
        self.session = session
        self.repository = AuthRepository(session)

    async def start_session(self, user_id: int, previous: str | None) -> str:
        if previous:
            await self.repository.revoke(token_hash(previous))
        token = secrets.token_urlsafe(32)
        current = now()
        await self.repository.create_session(token_hash(token), user_id, current + timedelta(days=SESSION_DAYS), current)
        return token

    async def register(self, payload: Registration, previous: str | None) -> tuple[User, str]:
        encoded = await run_in_threadpool(password_hash, payload.password)
        try:
            user = await self.repository.create_user(
                username=payload.username, email=payload.email.lower(),
                display_name=payload.displayName, password_hash=encoded,
            )
            token = await self.start_session(user.id, previous)
            await self.session.commit()
        except IntegrityError as error:
            await self.session.rollback()
            raise HTTPException(409, "用户名或邮箱已被使用") from error
        return user, token

    async def login(self, payload: Login, previous: str | None) -> tuple[User, str]:
        user = await self.repository.by_username(payload.username)
        encoded = user.password_hash if user else DUMMY_PASSWORD_HASH
        valid = await run_in_threadpool(verify_password, payload.password, encoded)
        if not valid or not user or user.status != "active":
            raise HTTPException(401, "用户名或密码不正确")
        token = await self.start_session(user.id, previous)
        await self.session.commit()
        return user, token

    async def logout(self, token: str | None) -> None:
        if token:
            await self.repository.revoke(token_hash(token))
            await self.session.commit()
