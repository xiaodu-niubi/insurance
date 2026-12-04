from uuid import UUID

from fastapi import APIRouter, Depends
from pydantic import BaseModel
from sqlalchemy.ext.asyncio import AsyncSession

from app.infra.database import get_session
from app.modules.auth.dependencies import current_user
from app.modules.order.schemas import OrderInput, OrderOutput
from app.modules.order.service import OrderService
from app.modules.policy.schemas import PolicyOutput

router = APIRouter(prefix="/api/business/orders", tags=["传统业务·订单管理"])


class PaymentOutput(BaseModel):
    order: OrderOutput
    policy: PolicyOutput


@router.get("", response_model=list[OrderOutput])
async def list_orders(user=Depends(current_user), session: AsyncSession = Depends(get_session)):
    return await OrderService(session).list(user.id)


@router.post("", response_model=OrderOutput, status_code=201)
async def create_order(payload: OrderInput, user=Depends(current_user), session: AsyncSession = Depends(get_session)):
    return await OrderService(session).create(payload, user.id)


@router.get("/{order_id}", response_model=OrderOutput)
async def get_order(order_id: UUID, user=Depends(current_user), session: AsyncSession = Depends(get_session)):
    service = OrderService(session)
    return await service.response(await service.get_owned(order_id, user.id))


@router.post("/{order_id}/cancel", response_model=OrderOutput)
async def cancel_order(order_id: UUID, user=Depends(current_user), session: AsyncSession = Depends(get_session)):
    return await OrderService(session).cancel(order_id, user.id)


@router.post("/{order_id}/pay", response_model=PaymentOutput)
async def pay_order(order_id: UUID, user=Depends(current_user), session: AsyncSession = Depends(get_session)):
    return await OrderService(session).pay(order_id, user.id)

