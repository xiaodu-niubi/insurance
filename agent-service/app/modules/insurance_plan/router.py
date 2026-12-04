from uuid import UUID

from fastapi import APIRouter, Depends
from sqlalchemy.ext.asyncio import AsyncSession

from app.infra.database import get_session
from app.modules.auth.dependencies import current_user
from app.modules.auth.models import User
from .service import InsurancePlanService

router = APIRouter(prefix="/api/v1/insurance-plans", tags=["保险方案"])


@router.get("")
async def list_plans(user: User = Depends(current_user), session: AsyncSession = Depends(get_session)):
    return await InsurancePlanService(session).list_plans(user.id)


@router.get("/{plan_id}")
async def get_plan(plan_id: UUID, user: User = Depends(current_user), session: AsyncSession = Depends(get_session)):
    return await InsurancePlanService(session).get_plan(plan_id, user.id)


@router.patch("/{plan_id}/items/{item_id}/insured")
async def mark_insured(plan_id: UUID, item_id: UUID, user: User = Depends(current_user), session: AsyncSession = Depends(get_session)):
    # 兼容旧页面，但只有已有已支付订单和对应保单时才允许同步状态。
    return await InsurancePlanService(session).sync_insured(plan_id, item_id, user.id)
