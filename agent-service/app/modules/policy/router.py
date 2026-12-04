from uuid import UUID

from fastapi import APIRouter, Depends, Response
from sqlalchemy.ext.asyncio import AsyncSession

from app.infra.database import get_session
from app.modules.auth.dependencies import current_user
from app.modules.policy.schemas import PolicyInput, PolicyOutput
from app.modules.policy.service import PolicyService

router = APIRouter(prefix="/api/business/policies", tags=["传统业务·保单管理"])


@router.get("", response_model=list[PolicyOutput])
async def list_policies(user=Depends(current_user), session: AsyncSession = Depends(get_session)):
    return await PolicyService(session).list(user.id)


@router.get("/{policy_id}", response_model=PolicyOutput)
async def get_policy(policy_id: UUID, user=Depends(current_user), session: AsyncSession = Depends(get_session)):
    service = PolicyService(session)
    return service.serialize(await service.get_owned(policy_id, user.id))


@router.patch("/{policy_id}", response_model=PolicyOutput)
async def update_policy(policy_id: UUID, payload: PolicyInput,
                        user=Depends(current_user), session: AsyncSession = Depends(get_session)):
    return await PolicyService(session).update(policy_id, payload, user.id)


@router.get("/{policy_id}/document")
async def download_policy(policy_id: UUID, user=Depends(current_user), session: AsyncSession = Depends(get_session)):
    content = await PolicyService(session).document(policy_id, user.id)
    return Response(content, media_type="text/plain; charset=utf-8", headers={
        "Content-Disposition": f'attachment; filename="demo-policy-{policy_id}.txt"',
        "Cache-Control": "no-store",
    })
