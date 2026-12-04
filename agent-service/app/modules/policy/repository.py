from uuid import UUID

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.modules.policy.models import Policy


class PolicyRepository:
    def __init__(self, session: AsyncSession):
        self.session = session

    async def owned(self, policy_id: UUID, user_id: int, *, lock: bool = False) -> Policy | None:
        statement = select(Policy).where(Policy.id == policy_id, Policy.user_id == user_id, Policy.is_demo.is_(True))
        if lock:
            statement = statement.with_for_update()
        return await self.session.scalar(statement)

    async def list_owned(self, user_id: int) -> list[Policy]:
        return list((await self.session.scalars(select(Policy).where(
            Policy.user_id == user_id, Policy.is_demo.is_(True)
        ).order_by(Policy.created_at.desc(), Policy.id.desc()))).all())

    async def add(self, policy: Policy) -> Policy:
        self.session.add(policy)
        await self.session.flush()
        return policy

