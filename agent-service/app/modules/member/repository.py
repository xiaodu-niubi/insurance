from sqlalchemy import select, text
from sqlalchemy.ext.asyncio import AsyncSession

from app.modules.member.models import FamilyMember


class MemberRepository:
    def __init__(self, session: AsyncSession):
        self.session = session

    async def list(self, user_id: int) -> list[FamilyMember]:
        rows = await self.session.scalars(
            select(FamilyMember).where(FamilyMember.user_id == user_id).order_by(FamilyMember.id)
        )
        return list(rows)

    async def owned(self, member_id: int, user_id: int) -> FamilyMember | None:
        return await self.session.scalar(
            select(FamilyMember).where(FamilyMember.id == member_id, FamilyMember.user_id == user_id).with_for_update()
        )

    def create(self, user_id: int, values: dict) -> FamilyMember:
        member = FamilyMember(user_id=user_id, **values)
        self.session.add(member)
        return member

    async def has_orders(self, member_id: int, user_id: int) -> bool:
        # Orders retain the insured snapshot even after a profile changes.
        return bool(await self.session.scalar(text(
            "SELECT EXISTS (SELECT 1 FROM orders WHERE user_id = :user_id AND member_id = :member_id)"
        ), {"user_id": user_id, "member_id": member_id}))

    async def remove_unused_quotes(self, member_id: int, user_id: int) -> None:
        await self.session.execute(text(
            "DELETE FROM premium_quotes q WHERE q.user_id = :user_id "
            "AND q.request_params ->> 'member_id' = :member_id "
            "AND NOT EXISTS (SELECT 1 FROM orders o WHERE q.id = ANY(o.quote_ids))"
        ), {"user_id": user_id, "member_id": str(member_id)})

    async def delete(self, member: FamilyMember) -> None:
        await self.session.delete(member)
