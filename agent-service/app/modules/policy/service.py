from datetime import datetime, time, timedelta
from decimal import Decimal
from uuid import UUID, uuid4

from fastapi import HTTPException
from sqlalchemy.ext.asyncio import AsyncSession

from app.common.business import CHINA, identifier, now, today
from app.modules.order.models import Order
from app.modules.policy.models import Policy
from app.modules.policy.repository import PolicyRepository
from app.modules.policy.schemas import PolicyInput


class PolicyService:
    def __init__(self, session: AsyncSession):
        self.session = session
        self.repository = PolicyRepository(session)

    @staticmethod
    def serialize(policy: Policy) -> dict:
        snapshot = policy.policy_snapshot or {}
        status = policy.status
        if status == "active" and policy.expires_at and policy.expires_at < now():
            status = "expired"
        return {
            "id": str(policy.id),
            "policy_number": policy.policy_number,
            "order_id": str(policy.order_id),
            "product_id": policy.product_id,
            "product_name": snapshot.get("product_name", ""),
            "category": snapshot.get("category", ""),
            "insurer": snapshot.get("insurer", ""),
            "member_id": policy.member_id,
            "insured_name": policy.insured_name,
            "holder_name": policy.holder_name,
            "premium_amount": float(policy.premium_amount or 0),
            "coverage_amount": float(policy.coverage_amount or 0),
            "status": status,
            "effective_at": policy.effective_at.astimezone(CHINA).isoformat(),
            "expires_at": policy.expires_at.astimezone(CHINA).isoformat() if policy.expires_at else None,
            "renewal_reminder": policy.renewal_reminder,
            "is_demo": True,
            "created_at": policy.created_at.isoformat(),
        }

    async def get_owned(self, policy_id: UUID, user_id: int, *, lock: bool = False) -> Policy:
        policy = await self.repository.owned(policy_id, user_id, lock=lock)
        if policy is None:
            raise HTTPException(404, "保单不存在或无权访问")
        return policy

    async def list(self, user_id: int) -> list[dict]:
        return [self.serialize(policy) for policy in await self.repository.list_owned(user_id)]

    async def update(self, policy_id: UUID, payload: PolicyInput, user_id: int) -> dict:
        policy = await self.get_owned(policy_id, user_id, lock=True)
        policy.renewal_reminder = payload.renewal_reminder
        await self.session.commit()
        return self.serialize(policy)

    async def issue_for_order(self, order: Order) -> Policy:
        """调用方持有订单锁；仅 flush，随模拟支付一起原子提交。"""
        item = order.items[0]
        product = item["product_snapshot"]
        member = item["member_snapshot"]
        effective = datetime.combine(today(), time.min, tzinfo=CHINA)
        try:
            next_year = effective.replace(year=effective.year + 1)
        except ValueError:
            next_year = effective.replace(year=effective.year + 1, day=28)
        issued = now()
        policy = Policy(
            id=uuid4(), user_id=order.user_id, order_id=order.id,
            product_id=product["id"], member_id=order.member_id,
            policy_number=identifier("DEMO-PL-"), status="active",
            effective_at=effective, expires_at=next_year - timedelta(seconds=1),
            holder_name=item["holder_name"], insured_name=member["name"],
            insured_phone=item["holder_phone"], coverage_amount=Decimal(str(item["coverage_amount"])),
            premium_amount=order.total_premium, payment_frequency="annual",
            policy_snapshot={
                "order_id": str(order.id), "product_id": product["id"],
                "product_name": product["name"], "category": product["category"],
                "insurer": product["insurer"], "member_id": order.member_id,
                "product_snapshot": product, "member_snapshot": member,
                "is_demo": True,
            },
            coverage_snapshot={"coverage_amount": item["coverage_amount"], "is_demo": True},
            paid_at=issued, issued_at=issued, renewal_reminder=True, is_demo=True,
        )
        return await self.repository.add(policy)

    async def document(self, policy_id: UUID, user_id: int) -> str:
        policy = self.serialize(await self.get_owned(policy_id, user_id))
        return (
            "安心保 · 模拟保单凭证\n"
            "本文件仅用于业务流程演示，不是保险合同，不产生保险保障或承保责任。\n\n"
            f"模拟保单号：{policy['policy_number']}\n产品：{policy['product_name']}\n"
            f"保险公司：{policy['insurer']}\n投保人：{policy['holder_name']}\n"
            f"被保人：{policy['insured_name']}\n模拟保费：¥{policy['premium_amount']:.2f}\n"
            f"模拟保额：¥{policy['coverage_amount']:,.0f}\n"
            f"模拟期间：{policy['effective_at']} 至 {policy['expires_at']}\n\n"
            "模拟支付未扣除真实款项。正式投保、核保、支付及出单需另行对接持牌保险机构。\n"
        )

