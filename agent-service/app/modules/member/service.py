from fastapi import HTTPException
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from app.modules.member.models import FamilyMember
from app.modules.member.repository import MemberRepository
from app.modules.member.schemas import MemberInput


class MemberService:
    def __init__(self, session: AsyncSession):
        self.session = session
        self.repository = MemberRepository(session)

    async def list(self, user_id: int) -> list[FamilyMember]:
        return await self.repository.list(user_id)

    async def owned(self, member_id: int, user_id: int) -> FamilyMember:
        member = await self.repository.owned(member_id, user_id)
        if member is None:
            raise HTTPException(404, "成员不存在或不属于当前账户")
        return member

    async def save(self, member: FamilyMember) -> FamilyMember:
        try:
            await self.session.commit()
        except IntegrityError as error:
            await self.session.rollback()
            raise HTTPException(409, "账户中已存在本人档案，请修改已有成员") from error
        await self.session.refresh(member)
        return member

    async def create(self, user_id: int, payload: MemberInput) -> FamilyMember:
        return await self.save(self.repository.create(user_id, payload.model_dump()))

    async def update(self, member_id: int, user_id: int, payload: MemberInput) -> FamilyMember:
        member = await self.owned(member_id, user_id)
        for key, value in payload.model_dump().items():
            setattr(member, key, value)
        return await self.save(member)

    async def delete(self, member_id: int, user_id: int) -> None:
        member = await self.owned(member_id, user_id)
        if await self.repository.has_orders(member_id, user_id):
            raise HTTPException(409, "该成员已关联订单或保单，不能删除")
        try:
            await self.repository.remove_unused_quotes(member_id, user_id)
            await self.repository.delete(member)
            await self.session.commit()
        except IntegrityError as error:
            await self.session.rollback()
            raise HTTPException(409, "该成员已关联订单或保单，不能删除") from error
