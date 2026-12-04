from sqlalchemy import delete, select
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.ext.asyncio import AsyncSession

from app.modules.favorite.models import ProductFavorite
from app.modules.product.models import Product


class FavoriteRepository:
    def __init__(self, session: AsyncSession):
        self.session = session

    async def list(self, user_id: int) -> list[int]:
        return list(await self.session.scalars(
            select(ProductFavorite.product_id).where(ProductFavorite.user_id == user_id)
            .order_by(ProductFavorite.product_id)
        ))

    async def product(self, product_id: int) -> Product | None:
        return await self.session.get(Product, product_id)

    async def add(self, user_id: int, product_id: int) -> None:
        await self.session.execute(insert(ProductFavorite).values(
            user_id=user_id, product_id=product_id,
        ).on_conflict_do_nothing(index_elements=["user_id", "product_id"]))

    async def remove(self, user_id: int, product_id: int) -> None:
        await self.session.execute(delete(ProductFavorite).where(
            ProductFavorite.user_id == user_id, ProductFavorite.product_id == product_id,
        ))
