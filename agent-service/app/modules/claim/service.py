import hashlib
import json
from uuid import UUID, uuid4

from fastapi import HTTPException
from sqlalchemy.ext.asyncio import AsyncSession

from app.common.business import CHINA, identifier, now, today
from app.modules.claim.models import Claim, ClaimRequest
from app.modules.claim.repository import ClaimRepository
from app.modules.claim.schemas import ClaimInput
from app.modules.policy.service import PolicyService


MATERIALS = {
    "medical": ["门诊或住院病历", "医疗费用发票及费用清单", "出院小结（住院时）", "被保险人身份证明及收款账户"],
    "accident": ["事故经过说明或事故证明", "诊断证明与病历", "医疗费用发票（涉及医疗费用时）", "被保险人身份证明及收款账户"],
    "critical_illness": ["专科医生诊断证明", "病理或相关检查报告", "完整病历及出院小结", "被保险人身份证明及收款账户"],
    "life": ["保险事故证明", "受益人身份证明", "受益人与被保险人关系证明", "收款账户资料"],
}
class ClaimService:
    def __init__(self, session: AsyncSession):
        self.session = session
        self.repository = ClaimRepository(session)
        self.policies = PolicyService(session)

    async def serialize(self, claim: Claim) -> dict:
        policy = await self.policies.get_owned(claim.policy_id, claim.user_id)
        policy_data = self.policies.serialize(policy)
        return {
            "id": claim.id,
            "claim_number": claim.claim_number,
            "policy_id": claim.policy_id,
            "product_name": policy_data["product_name"],
            "insured_name": policy.insured_name,
            "claim_type": claim.claim_type,
            "amount": float(claim.amount),
            "incident_date": claim.incident_date,
            "description": claim.description,
            "contact_phone": claim.contact_phone,
            "status": claim.status,
            "submitted_at": claim.submitted_at,
            "updated_at": claim.updated_at,
            "timeline": [{
                "title": "报案已登记",
                "description": "模拟报案已保存。请按材料清单准备资料；实际受理与赔付需由保险公司审核。",
                "at": claim.submitted_at,
            }],
            "required_materials": MATERIALS[claim.claim_type],
            "is_demo": True,
        }

    async def list_claims(self, user_id: int) -> list[dict]:
        return [await self.serialize(claim) for claim in await self.repository.list_owned(user_id)]

    async def get_claim(self, claim_id: UUID, user_id: int) -> dict:
        claim = await self.repository.get_owned(claim_id, user_id)
        if claim is None:
            raise HTTPException(404, "报案不存在或不属于当前账户")
        return await self.serialize(claim)

    async def create_claim(self, payload: ClaimInput, user_id: int, idempotency_key: str | None) -> dict:
        if idempotency_key is not None and (
            not 8 <= len(idempotency_key) <= 160 or idempotency_key != idempotency_key.strip()
        ):
            raise HTTPException(422, "报案请求标识需为8至160个字符，且不含首尾空格")
        canonical = payload.model_dump(mode="json", exclude={"amount"}) | {"amount_cents": int(payload.amount * 100)}
        request_hash = hashlib.sha256(
            json.dumps(canonical, sort_keys=True, ensure_ascii=False, separators=(",", ":")).encode()
        ).hexdigest()
        try:
            if idempotency_key is not None:
                await self.repository.lock_request(user_id, idempotency_key)
                previous = await self.repository.get_request(user_id, idempotency_key)
                if previous is not None:
                    if previous.request_hash != request_hash:
                        raise HTTPException(409, "该次报案已提交，但重试内容发生变化；请先查看已有报案")
                    result = await self.get_claim(previous.claim_id, user_id)
                    await self.session.commit()
                    return result

            policy = await self.policies.get_owned(payload.policy_id, user_id)
            if payload.incident_date > today():
                raise HTTPException(422, "出险日期不能晚于今天")
            if not (
                policy.effective_at.astimezone(CHINA).date()
                <= payload.incident_date
                <= policy.expires_at.astimezone(CHINA).date()
            ):
                raise HTTPException(422, "出险日期必须在保单保障期间内")
            # Intake is not a coverage determination. Valid riders can cover
            # incidents outside the product's primary insurance category.
            if payload.amount > policy.coverage_amount:
                raise HTTPException(422, "申请金额不能超过模拟保单保额")

            created = now()
            claim = Claim(
                id=uuid4(),
                claim_number=identifier("DEMO-CL-"),
                user_id=user_id,
                product_id=policy.product_id,
                policy_id=policy.id,
                claim_type=payload.claim_type,
                amount=payload.amount,
                incident_date=payload.incident_date,
                description=payload.description,
                contact_phone=payload.contact_phone,
                status="submitted",
                submitted_at=created,
                updated_at=created,
                is_demo=True,
            )
            request = ClaimRequest(
                user_id=user_id,
                idempotency_key=idempotency_key,
                request_hash=request_hash,
                claim_id=claim.id,
                created_at=created,
            ) if idempotency_key is not None else None
            await self.repository.add(claim, request)
            result = await self.serialize(claim)
            await self.session.commit()
            return result
        except Exception:
            await self.session.rollback()
            raise
