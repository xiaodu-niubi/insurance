from fastapi import APIRouter, Depends
from sqlalchemy.ext.asyncio import AsyncSession

from app.infra.database import get_session
from app.modules.auth.dependencies import current_user
from app.modules.auth.models import User
from app.modules.favorite.schemas import FavoritesResponse
from app.modules.favorite.service import FavoriteService

router = APIRouter(prefix="/api/business/favorites", tags=["传统业务 · 产品收藏"])


@router.get("", response_model=FavoritesResponse)
async def list_favorites(user: User = Depends(current_user), session: AsyncSession = Depends(get_session)):
    return await FavoriteService(session).list(user.id)


@router.put("/{product_id}", status_code=204)
async def add_favorite(product_id: int, user: User = Depends(current_user),
                       session: AsyncSession = Depends(get_session)):
    await FavoriteService(session).add(user.id, product_id)


@router.delete("/{product_id}", status_code=204)
async def remove_favorite(product_id: int, user: User = Depends(current_user),
                          session: AsyncSession = Depends(get_session)):
    await FavoriteService(session).remove(user.id, product_id)
