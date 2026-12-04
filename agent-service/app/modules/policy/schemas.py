from datetime import datetime
from typing import Literal
from uuid import UUID

from pydantic import BaseModel

from app.common.business import Input


class PolicyInput(Input):
    renewal_reminder: bool


class PolicyOutput(BaseModel):
    id: UUID
    policy_number: str
    order_id: UUID
    product_id: int
    product_name: str
    category: str
    insurer: str
    member_id: int
    insured_name: str
    holder_name: str
    premium_amount: float
    coverage_amount: float
    status: Literal["active", "expired", "pending", "terminated"]
    effective_at: datetime
    expires_at: datetime | None
    renewal_reminder: bool
    is_demo: Literal[True] = True
    created_at: datetime

