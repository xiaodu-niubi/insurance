from fastapi import APIRouter, Depends
from sqlalchemy.ext.asyncio import AsyncSession

from app.infra.database import get_session
from app.modules.auth.dependencies import current_user
from app.modules.quote.schemas import QuoteInput, QuoteOutput
from app.modules.quote.service import QuoteService

router = APIRouter(prefix="/api/business/quotes", tags=["传统业务·保费试算"])


@router.post("", response_model=QuoteOutput, status_code=201)
async def create_quote(payload: QuoteInput, user=Depends(current_user),
                       session: AsyncSession = Depends(get_session)):
    return await QuoteService(session).create(payload, user.id)
