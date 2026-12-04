import hashlib
from uuid import UUID

from sqlalchemy import select, text
from sqlalchemy.ext.asyncio import AsyncSession

from app.modules.claim.models import Claim, ClaimRequest


class ClaimRepository:
    def __init__(self, session: AsyncSession):
        self.session = session

    async def list_owned(self, user_id: int) -> list[Claim]:
        rows = await self.session.scalars(
            select(Claim)
            .where(Claim.user_id == user_id, Claim.is_demo.is_(True))
            .order_by(Claim.submitted_at.desc(), Claim.id.desc())
        )
        return list(rows.all())

    async def get_owned(self, claim_id: UUID, user_id: int) -> Claim | None:
        return await self.session.scalar(
            select(Claim).where(Claim.id == claim_id, Claim.user_id == user_id, Claim.is_demo.is_(True))
        )

    async def lock_request(self, user_id: int, idempotency_key: str) -> None:
        # A transaction-scoped PostgreSQL lock serializes concurrent retries, even
        # before an idempotency record exists. The hash only identifies the lock;
        # the full user/key pair remains the unique database key.
        digest = hashlib.sha256(f"business-claim:{user_id}:{idempotency_key}".encode()).digest()
        lock_id = int.from_bytes(digest[:8], byteorder="big", signed=True)
        await self.session.execute(text("SELECT pg_advisory_xact_lock(:lock_id)"), {"lock_id": lock_id})

    async def get_request(self, user_id: int, idempotency_key: str) -> ClaimRequest | None:
        return await self.session.get(ClaimRequest, (user_id, idempotency_key))

    async def add(self, claim: Claim, request: ClaimRequest | None = None) -> None:
        self.session.add(claim)
        # Explicit ordering keeps the claim FK valid without ORM relationships.
        await self.session.flush()
        if request is not None:
            self.session.add(request)
            await self.session.flush()
