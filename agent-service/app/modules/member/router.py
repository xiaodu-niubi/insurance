from fastapi import APIRouter, Depends
from sqlalchemy.ext.asyncio import AsyncSession

from app.infra.database import get_session
from app.modules.auth.dependencies import current_user
from app.modules.auth.models import User
from app.modules.member.schemas import MemberInput, MemberResponse
from app.modules.member.service import MemberService

router = APIRouter(prefix="/api/business/members", tags=["传统业务 · 家庭成员"])


@router.get("", response_model=list[MemberResponse])
async def list_members(user: User = Depends(current_user), session: AsyncSession = Depends(get_session)):
    return await MemberService(session).list(user.id)


@router.post("", response_model=MemberResponse, status_code=201)
async def create_member(payload: MemberInput, user: User = Depends(current_user), session: AsyncSession = Depends(get_session)):
    return await MemberService(session).create(user.id, payload)


@router.patch("/{member_id}", response_model=MemberResponse)
async def update_member(member_id: int, payload: MemberInput, user: User = Depends(current_user), session: AsyncSession = Depends(get_session)):
    return await MemberService(session).update(member_id, user.id, payload)


@router.delete("/{member_id}", status_code=204)
async def delete_member(member_id: int, user: User = Depends(current_user), session: AsyncSession = Depends(get_session)):
    await MemberService(session).delete(member_id, user.id)
