from uuid import UUID

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.modules.member.models import FamilyMember
from app.modules.product.models import Product
from app.modules.quote.models import PremiumQuote


class QuoteRepository:
    def __init__(self, session: AsyncSession):
        self.session = session

    async def product(self, product_id: int) -> Product | None:
        return await self.session.scalar(select(Product).where(
            Product.id == product_id, Product.status == "active"))

    async def member(self, member_id: int, user_id: int, *, lock: bool = False) -> FamilyMember | None:
        statement = select(FamilyMember).where(
            FamilyMember.id == member_id, FamilyMember.user_id == user_id)
        if lock:
            statement = statement.with_for_update()
        return await self.session.scalar(statement)

    async def owned(self, quote_id: UUID, user_id: int, *, lock: bool = False) -> PremiumQuote | None:
        statement = select(PremiumQuote).where(
            PremiumQuote.id == quote_id,
            PremiumQuote.user_id == user_id,
            PremiumQuote.pricing_mode == "demo_formula",
            PremiumQuote.result["is_demo"].as_boolean().is_(True),
        )
        if lock:
            statement = statement.with_for_update()
        return await self.session.scalar(statement)

    async def add(self, quote: PremiumQuote) -> PremiumQuote:
        self.session.add(quote)
        await self.session.flush()
        return quote

