from datetime import datetime

from sqlalchemy import delete, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.modules.auth.models import BusinessSession, User


class AuthRepository:
    def __init__(self, session: AsyncSession):
        self.session = session

    async def by_username(self, username: str) -> User | None:
        return await self.session.scalar(select(User).where(User.username == username))

    async def create_user(self, **values) -> User:
        user = User(**values)
        self.session.add(user)
        await self.session.flush()
        return user

    async def authenticated(self, digest: str, current: datetime) -> User | None:
        return await self.session.scalar(
            select(User).join(BusinessSession, BusinessSession.user_id == User.id).where(
                BusinessSession.token_hash == digest,
                BusinessSession.expires_at > current,
                User.status == "active",
            )
        )

    async def revoke(self, digest: str) -> None:
        await self.session.execute(delete(BusinessSession).where(BusinessSession.token_hash == digest))

    async def create_session(self, digest: str, user_id: int, expires_at: datetime, current: datetime) -> None:
        await self.session.execute(delete(BusinessSession).where(BusinessSession.expires_at <= current))
        self.session.add(BusinessSession(token_hash=digest, user_id=user_id, expires_at=expires_at))
