from uuid import UUID

from fastapi import APIRouter, Depends, Header
from sqlalchemy.ext.asyncio import AsyncSession

from app.infra.database import get_session
from app.modules.auth.dependencies import current_user
from app.modules.auth.models import User
from app.modules.claim.schemas import ClaimInput, ClaimResponse
from app.modules.claim.service import ClaimService


router = APIRouter(prefix="/api/business/claims", tags=["传统业务 · 理赔报案"])


async def get_claim_service(session: AsyncSession = Depends(get_session)) -> ClaimService:
    return ClaimService(session)


@router.get("", response_model=list[ClaimResponse])
async def list_claims(
    user: User = Depends(current_user),
    service: ClaimService = Depends(get_claim_service),
):
    return await service.list_claims(user.id)


@router.post("", status_code=201, response_model=ClaimResponse)
async def create_claim(
    payload: ClaimInput,
    idempotency_key: str | None = Header(default=None, alias="Idempotency-Key"),
    user: User = Depends(current_user),
    service: ClaimService = Depends(get_claim_service),
):
    return await service.create_claim(payload, user.id, idempotency_key)


@router.get("/{claim_id}", response_model=ClaimResponse)
async def get_claim(
    claim_id: UUID,
    user: User = Depends(current_user),
    service: ClaimService = Depends(get_claim_service),
):
    return await service.get_claim(claim_id, user.id)
