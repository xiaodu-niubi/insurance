from uuid import UUID, uuid4

from fastapi import HTTPException
from sqlalchemy.ext.asyncio import AsyncSession

from app.common.business import identifier, product_payload
from app.modules.order.models import Order
from app.modules.order.repository import OrderRepository
from app.modules.order.schemas import OrderInput
from app.modules.policy.service import PolicyService
from app.modules.quote.service import QuoteService
from app.modules.insurance_plan.service import InsurancePlanService


class OrderService:
    def __init__(self, session: AsyncSession):
        self.session = session
        self.repository = OrderRepository(session)

    @staticmethod
    def serialize(order: Order, policy_id: UUID | None = None) -> dict:
        item = order.items[0]
        product = item["product_snapshot"]
        member = item["member_snapshot"]
        return {
            "id": str(order.id),
            "order_number": order.order_number,
            "product_id": product["id"],
            "product_name": product["name"],
            "category": product["category"],
            "insurer": product["insurer"],
            "member_id": order.member_id,
            "insured_name": member["name"],
            "holder_name": item["holder_name"],
            "holder_phone": item["holder_phone"],
            "premium_amount": float(order.total_premium),
            "coverage_amount": item["coverage_amount"],
            "status": order.status,
            "created_at": order.created_at.isoformat(),
            "is_demo": True,
            "policy_id": str(policy_id) if policy_id else None,
            "plan_item_id": str(order.plan_item_id) if order.plan_item_id else None,
        }

    async def response(self, order: Order) -> dict:
        policy = await self.repository.policy(order.id, order.user_id)
        return self.serialize(order, policy.id if policy else None)

    async def get_owned(self, order_id: UUID, user_id: int, *, lock: bool = False) -> Order:
        order = await self.repository.owned(order_id, user_id, lock=lock)
        if order is None:
            raise HTTPException(404, "订单不存在或无权访问")
        return order

    async def list(self, user_id: int) -> list[dict]:
        return [self.serialize(order, policy_id) for order, policy_id in await self.repository.list_owned(user_id)]

    async def existing_response(self, order: Order, payload: OrderInput) -> dict:
        if order.status == "cancelled":
            raise HTTPException(409, "该报价对应的订单已取消，请重新试算")
        item = order.items[0]
        if order.plan_item_id != payload.plan_item_id:
            raise HTTPException(409, "该报价已用于其他方案，请重新试算")
        if item["holder_name"] != payload.holder_name or item["holder_phone"] != payload.holder_phone:
            raise HTTPException(409, "该报价已用于其他投保人信息，请重新试算")
        return await self.response(order)

    async def create(self, payload: OrderInput, user_id: int) -> dict:
        quotes = QuoteService(self.session)
        quote = await quotes.get_owned(payload.quote_id, user_id)
        existing = await self.repository.by_quote(quote.id, user_id)
        if existing is not None:
            return await self.existing_response(existing, payload)
        # 先锁成员再锁报价，与成员删除使用相同顺序，避免互相等待。
        product, _ = await quotes.validate_current(quote, user_id)
        # 开启事务锁，避免并发创建订单
        quote = await quotes.get_owned(payload.quote_id, user_id, lock=True)
        # 二次幂等检查(锁内)
        existing = await self.repository.by_quote(quote.id, user_id)
        if existing is not None:
            return await self.existing_response(existing, payload)
        if payload.plan_item_id:
            # 锁定方案条目 + 校验产品/成员匹配
            await InsurancePlanService(self.session).reserve_item(
                payload.plan_item_id, user_id, product.id, quote.request_params["member_id"])
        order = Order(
            id=uuid4(), user_id=user_id, order_number=identifier("DEMO-OR-"),
            quote_id=quote.id, quote_ids=[quote.id], member_id=quote.request_params["member_id"],
            items=[{
                "product_snapshot": product_payload(product),
                "member_snapshot": quote.request_params["member_snapshot"],
                "holder_name": payload.holder_name, "holder_phone": payload.holder_phone,
                "coverage_amount": quote.request_params["coverage_amount"],
                "disclosure_accepted": True, "health_confirmed": True,
            }],
            total_premium=quote.total_premium, status="pending_payment", is_demo=True,
            plan_item_id=payload.plan_item_id,
        )
        await self.repository.add(order)
        await self.session.commit()
        return self.serialize(order)

    async def cancel(self, order_id: UUID, user_id: int) -> dict:
        order = await self.get_owned(order_id, user_id, lock=True)
        if order.status == "cancelled":
            return self.serialize(order)
        if order.status not in {"pending_payment", "cancelled"}:
            raise HTTPException(409, "已支付的订单不能取消")
        order.status = "cancelled"
        if order.plan_item_id:
            await InsurancePlanService(self.session).update_status(order.plan_item_id, user_id, "uninsured")
        await self.session.commit()
        return self.serialize(order)

    async def pay(self, order_id: UUID, user_id: int) -> dict:
        order = await self.get_owned(order_id, user_id, lock=True)
        if order.status == "cancelled":
            raise HTTPException(409, "订单已取消，不能支付")
        policy = await self.repository.policy(order.id, user_id)
        if policy is not None:
            return {"order": self.serialize(order, policy.id), "policy": PolicyService.serialize(policy)}
        if order.status != "pending_payment":
            raise HTTPException(409, "当前订单状态不支持模拟支付")
        quotes = QuoteService(self.session)
        quote = await quotes.get_owned(order.quote_id, user_id)
        await quotes.validate_current(quote, user_id)
        # 不接入支付网关；订单与唯一模拟保单在同一 PostgreSQL 事务提交。
        order.status = "paid"
        policy = await PolicyService(self.session).issue_for_order(order)
        if order.plan_item_id:
            await InsurancePlanService(self.session).update_status(order.plan_item_id, user_id, "insured")
        await self.session.commit()
        return {"order": self.serialize(order, policy.id), "policy": PolicyService.serialize(policy)}

