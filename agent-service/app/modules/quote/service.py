from datetime import timedelta, timezone
from decimal import Decimal, ROUND_HALF_UP
from uuid import UUID, uuid4

from fastapi import HTTPException
from sqlalchemy.ext.asyncio import AsyncSession

from app.common.business import now, validate_eligibility
from app.modules.member.models import FamilyMember
from app.modules.quote.models import PremiumQuote
from app.modules.quote.repository import QuoteRepository
from app.modules.quote.schemas import QuoteInput


def member_snapshot(member: FamilyMember) -> dict:
    return {
        "id": member.id,
        "name": member.name,
        "relation": member.relation,
        "birth_date": member.birth_date.isoformat(),
        "gender": member.gender,
        "created_at": member.created_at.astimezone(timezone.utc).isoformat(),
    }


class QuoteService:
    def __init__(self, session: AsyncSession):
        self.session = session
        self.repository = QuoteRepository(session)

    @staticmethod
    def serialize(quote: PremiumQuote) -> dict:
        params = quote.request_params
        return {
            "id": str(quote.id),
            "product_id": quote.product_id,
            "member_id": params["member_id"],
            "insured_name": params["member_snapshot"]["name"],
            "premium_amount": float(quote.total_premium),
            "coverage_amount": params["coverage_amount"],
            "has_social_security": params["has_social_security"],
            "expires_at": quote.expires_at.isoformat(),
            "pricing_mode": "demo_formula",
            "is_demo": True,
        }

    async def get_owned(self, quote_id: UUID, user_id: int, *, lock: bool = False) -> PremiumQuote:
        quote = await self.repository.owned(quote_id, user_id, lock=lock)
        if quote is None:
            raise HTTPException(404, "报价不存在或无权访问")
        return quote

    async def validate_current(self, quote: PremiumQuote, user_id: int):
        if quote.expires_at <= now():
            raise HTTPException(409, "报价已过期，请重新试算")
        # 校验被保人是否存在
        member = await self.repository.member(quote.request_params["member_id"], user_id, lock=True)
        if member is None:
            raise HTTPException(409, "被保人已删除，请重新选择成员并试算")
        # 校验被保人资料是否变更
        current_snapshot = member_snapshot(member)
        quoted_snapshot = quote.request_params["member_snapshot"]
        # 比较实际投保资料；创建时间的时区表示差异不属于成员资料变更。
        identity_fields = ("id", "name", "relation", "birth_date", "gender")
        if any(current_snapshot[key] != quoted_snapshot.get(key) for key in identity_fields):
            raise HTTPException(409, "被保人资料已变更，请重新试算")
        product = await self.repository.product(quote.product_id)
        if product is None:
            raise HTTPException(409, "产品已下架，请重新选择产品")
        # 校验产品是否可投保
        validate_eligibility(product, member)
        return product, member

    async def create(self, payload: QuoteInput, user_id: int) -> dict:
        member = await self.repository.member(payload.member_id, user_id, lock=True)
        if member is None:
            raise HTTPException(404, "家庭成员不存在或无权访问")
        product = await self.repository.product(payload.product_id)
        if product is None:
            raise HTTPException(404, "产品不存在或已下架")
        # 校验产品是否可投保
        age = validate_eligibility(product, member)
        if product.min_premium is None or product.min_premium <= 0:
            raise HTTPException(409, "该产品暂未配置有效保费，无法进行试算")
        # 计算年龄系数
        age_factor = Decimal(1) + Decimal(max(age - 20, 0)) * Decimal("0.025")
        # 计算社会安全系数(被保人【没有】社保)
        social_factor = Decimal("1.15") if (product.category == "medical"
                                            and not payload.has_social_security) else Decimal(1)
        # 最终保费 = 基础保费 × 年龄系数 × 社会安全系数 × (保额/30万)
        premium = ((product.min_premium * age_factor * social_factor * Decimal(payload.coverage_amount) / Decimal(300000))
                   .quantize(Decimal("0.01"), rounding=ROUND_HALF_UP))
        quote = PremiumQuote(
            id=uuid4(), user_id=user_id, product_id=product.id,
            request_params={"member_id": member.id, "member_snapshot": member_snapshot(member),
                            "coverage_amount": payload.coverage_amount,
                            "has_social_security": payload.has_social_security},
            result={"is_demo": True}, total_premium=premium,
            pricing_mode="demo_formula", expires_at=now() + timedelta(minutes=30),
        )
        await self.repository.add(quote)
        quote.result = self.serialize(quote)
        await self.session.commit()
        return self.serialize(quote)

