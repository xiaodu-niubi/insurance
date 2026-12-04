from uuid import UUID

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.modules.order.models import Order
from app.modules.policy.models import Policy


class OrderRepository:
    def __init__(self, session: AsyncSession):
        self.session = session

    async def owned(self, order_id: UUID, user_id: int, *, lock: bool = False) -> Order | None:
        statement = select(Order).where(Order.id == order_id, Order.user_id == user_id, Order.is_demo.is_(True))
        if lock:
            statement = statement.with_for_update()
        return await self.session.scalar(statement)

    async def by_quote(self, quote_id: UUID, user_id: int) -> Order | None:
        return await self.session.scalar(select(Order).where(
            Order.quote_id == quote_id, Order.user_id == user_id, Order.is_demo.is_(True)))

    async def policy(self, order_id: UUID, user_id: int) -> Policy | None:
        return await self.session.scalar(select(Policy).where(
            Policy.order_id == order_id, Policy.user_id == user_id, Policy.is_demo.is_(True)))

    async def list_owned(self, user_id: int):
        statement = select(Order, Policy.id).outerjoin(
            Policy, (Policy.order_id == Order.id) & (Policy.user_id == user_id) & Policy.is_demo.is_(True)
        ).where(Order.user_id == user_id, Order.is_demo.is_(True)).order_by(Order.created_at.desc(), Order.id.desc())
        return (await self.session.execute(statement)).all()

    async def add(self, order: Order) -> Order:
        self.session.add(order)
        await self.session.flush()
        return order

