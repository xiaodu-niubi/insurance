from uuid import UUID
from hashlib import sha256
import json
from decimal import Decimal

from fastapi import HTTPException
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError

from sqlalchemy.ext.asyncio import AsyncSession

from app.modules.insurance_plan.repository import InsurancePlanRepository
from app.modules.insurance_plan.schemas import InsurancePlanCreate
from app.modules.insurance_plan.models import InsurancePlan, InsurancePlanItem
from app.modules.product.models import Product
from app.modules.member.models import FamilyMember
from app.common.business import product_payload, today, validate_eligibility


class InsurancePlanService:
    def __init__(self, session: AsyncSession):
        self.session = session
        self.repository = InsurancePlanRepository(session)

    async def create_plan(
        self,
        user_id: int,
        data: InsurancePlanCreate,
        plan_id: UUID | None = None,
    ) -> UUID:
        digest = sha256(json.dumps(data.model_dump(mode="json"), sort_keys=True, ensure_ascii=False).encode()).hexdigest()
        if plan_id:
            previous = await self.session.get(InsurancePlan, plan_id)
            if previous:
                if previous.user_id != user_id or previous.request_hash != digest:
                    raise HTTPException(409, "方案请求标识与已有内容不一致")
                return previous.id
        try:
            data = await self.validate_plan(user_id, data)
            plan = await self.repository.create(
                user_id=user_id,
                data=data,
                plan_id=plan_id,
                request_hash=digest,
            )
            await self.session.commit()
            return plan.id
        except IntegrityError:
            await self.session.rollback()
            previous = await self.session.get(InsurancePlan, plan_id) if plan_id else None
            if previous and previous.user_id == user_id and previous.request_hash == digest:
                return previous.id
            raise
        except Exception:
            await self.session.rollback()
            raise

    async def validate_plan(self, user_id: int, data: InsurancePlanCreate) -> InsurancePlanCreate:
        profile = data.insured_profile
        birthday = profile.birth_date
        gender = profile.gender
        if profile.member_id:
            member = await self.session.scalar(select(FamilyMember).where(
                FamilyMember.id == profile.member_id, FamilyMember.user_id == user_id))
            if member is None:
                raise HTTPException(404, "家庭成员不存在或无权访问")
            birthday, gender = member.birth_date, member.gender
        if birthday is None:
            if profile.age is None:
                raise HTTPException(422, "请先提供被保险人年龄或选择家庭成员")
            try:
                birthday = today().replace(year=today().year - profile.age)
            except ValueError:
                birthday = today().replace(year=today().year - profile.age, day=28)
        items = []
        for item in data.items:
            product = await self.session.get(Product, item.product_id)
            if product is None or product.status != "active":
                raise HTTPException(422, "方案包含不存在或已下架的产品，请重新推荐")
            if item.category != product.category:
                raise HTTPException(422, "推荐产品的险种与产品目录不一致")
            validate_eligibility(product, {"birth_date": birthday, "gender": gender})
            if product.min_premium is None or product.min_premium <= 0:
                raise HTTPException(422, "推荐产品尚未配置有效参考保费")
            budget = item.annual_premium_budget if item.annual_premium_budget is not None else product.min_premium
            if budget < product.min_premium:
                raise HTTPException(422, "方案预算低于产品起始参考保费")
            items.append(item.model_copy(update={"product_name": product.name, "annual_premium_budget": budget}))
        if profile.annual_budget is not None and sum(item.annual_premium_budget for item in items) > profile.annual_budget:
            raise HTTPException(422, "方案总预算超过用户年度预算，请调整产品组合")
        return data.model_copy(update={"items": items})

    async def get_owned(self, plan_id: UUID, user_id: int, *, lock=False):
        plan = await self.repository.owned(plan_id, user_id, lock=lock)
        if plan is None:
            raise HTTPException(404, "方案不存在或无权访问")
        return plan

    async def get_plan(self, plan_id: UUID, user_id: int) -> dict:
        plan = await self.get_owned(plan_id, user_id)
        items = []
        for item in await self.repository.items(plan.id):
            product = await self.session.get(Product, item.product_id)
            items.append({**product_payload(product), "id": str(item.id), "plan_id": str(plan.id),
                "product_id": item.product_id, "product_name": product.name, "status": item.status,
                "priority": item.priority, "recommendation_reason": item.recommendation_reason,
                "annual_premium_budget": float(item.annual_premium_budget) if item.annual_premium_budget is not None else None})
        return {"id": str(plan.id), "plan_name": plan.plan_name, "summary": plan.summary,
                "insured_profile": plan.insured_profile, "status": plan.status,
                "annual_premium_budget": float(plan.annual_premium_budget) if plan.annual_premium_budget is not None else None,
                "items": items, "created_at": plan.created_at.isoformat()}

    async def list_plans(self, user_id: int) -> list[dict]:
        plans = await self.session.scalars(select(InsurancePlan).where(
            InsurancePlan.user_id == user_id).order_by(InsurancePlan.created_at.desc()))
        return [await self.get_plan(plan.id, user_id) for plan in plans]

    async def owned_item(self, item_id: UUID, user_id: int):
        # 始终先锁方案，再锁方案项，序列化该方案的状态汇总。
        plan = await self.session.scalar(select(InsurancePlan).join(InsurancePlanItem).where(
            InsurancePlanItem.id == item_id, InsurancePlan.user_id == user_id).with_for_update(of=InsurancePlan))
        if plan is None:
            raise HTTPException(404, "方案项不存在或无权访问")
        item = await self.session.scalar(select(InsurancePlanItem).where(
            InsurancePlanItem.id == item_id).with_for_update())
        return plan, item

    async def update_status(self, item_id: UUID, user_id: int, status: str):
        plan, item = await self.owned_item(item_id, user_id)
        item.status = status
        await self.session.flush()
        states = [row.status for row in await self.repository.items(plan.id)]
        plan.status = "insured" if all(value == "insured" for value in states) else (
            "applying" if any(value in {"insured", "applying"} for value in states) else "uninsured")

    async def reserve_item(self, item_id: UUID, user_id: int, product_id: int, member_id: int):
        from app.modules.order.models import Order
        plan, item = await self.owned_item(item_id, user_id)
        if item.product_id != product_id:
            raise HTTPException(422, "所选产品与推荐方案项不一致")
        if plan.insured_profile.get("member_id") not in {None, member_id}:
            raise HTTPException(422, "所选家庭成员与推荐方案不一致")
        member = await self.session.get(FamilyMember, member_id)
        if member is None or member.user_id != user_id:
            raise HTTPException(404, "家庭成员不存在或无权访问")
        current = today()
        age = current.year - member.birth_date.year - ((current.month, current.day) < (member.birth_date.month, member.birth_date.day))
        profile = plan.insured_profile
        if (profile.get("age") not in {None, age}
                or profile.get("gender") not in {None, member.gender}
                or profile.get("birth_date") not in {None, member.birth_date.isoformat()}):
            raise HTTPException(422, "所选成员资料与方案画像不一致，请重新推荐或选择对应成员")
        if item.status == "insured":
            raise HTTPException(409, "该方案项已完成模拟投保")
        pending = await self.session.scalar(select(Order).where(
            Order.plan_item_id == item.id, Order.status != "cancelled", Order.is_demo.is_(True)))
        if pending is not None:
            raise HTTPException(409, "该方案项已有订单，请到我的保单继续处理")
        await self.update_status(item.id, user_id, "applying")

    async def sync_insured(self, plan_id: UUID, item_id: UUID, user_id: int):
        from app.modules.order.models import Order
        from app.modules.policy.models import Policy
        await self.get_owned(plan_id, user_id, lock=True)
        plan, _ = await self.owned_item(item_id, user_id)
        if plan.id != plan_id:
            raise HTTPException(404, "方案项不属于当前方案")
        policy = await self.session.scalar(select(Policy).join(Order, Policy.order_id == Order.id).where(
            Order.plan_item_id == item_id, Order.user_id == user_id, Order.status == "paid", Policy.is_demo.is_(True)))
        if policy is None:
            raise HTTPException(409, "尚未完成模拟支付并生成保单，不能标记投保成功")
        await self.update_status(item_id, user_id, "insured")
        await self.session.commit()
        return await self.get_plan(plan_id, user_id)
