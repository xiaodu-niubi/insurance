from fastapi import HTTPException
from sqlalchemy.ext.asyncio import AsyncSession

from app.modules.favorite.repository import FavoriteRepository


class FavoriteService:
    def __init__(self, session: AsyncSession):
        self.session = session
        self.repository = FavoriteRepository(session)

    async def list(self, user_id: int) -> list[int]:
        return await self.repository.list(user_id)

    async def add(self, user_id: int, product_id: int) -> None:
        product = await self.repository.product(product_id)
        if product is None:
            raise HTTPException(404, "产品不存在")
        if product.status != "active":
            raise HTTPException(409, "该产品已下架，暂不可收藏")
        await self.repository.add(user_id, product_id)
        await self.session.commit()

    async def remove(self, user_id: int, product_id: int) -> None:
        await self.repository.remove(user_id, product_id)
        await self.session.commit()
