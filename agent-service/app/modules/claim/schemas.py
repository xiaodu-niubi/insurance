from datetime import date, datetime
from decimal import Decimal
from typing import Literal
from uuid import UUID

from pydantic import BaseModel, Field

from app.common.business import Input


class ClaimInput(Input):
    policy_id: UUID
    claim_type: Literal["medical", "accident", "critical_illness", "life"]
    amount: Decimal = Field(gt=0, le=10000000, decimal_places=2, allow_inf_nan=False)
    incident_date: date
    description: str = Field(min_length=10, max_length=2000)
    contact_phone: str = Field(pattern=r"^1[3-9]\d{9}$")


class ClaimTimelineItem(BaseModel):
    title: str
    description: str
    at: datetime


class ClaimResponse(BaseModel):
    id: UUID
    claim_number: str
    policy_id: UUID
    product_name: str
    insured_name: str
    claim_type: Literal["medical", "accident", "critical_illness", "life"]
    amount: float
    incident_date: date
    description: str
    contact_phone: str
    status: Literal["submitted"]
    submitted_at: datetime
    updated_at: datetime
    timeline: list[ClaimTimelineItem]
    required_materials: list[str]
    is_demo: Literal[True]
