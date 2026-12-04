from datetime import datetime
from typing import Literal
from uuid import UUID

from pydantic import BaseModel, Field

from app.common.business import Input


class OrderInput(Input):
    quote_id: UUID
    holder_name: str = Field(min_length=1, max_length=40)
    holder_phone: str = Field(pattern=r"^1[3-9]\d{9}$")
    disclosure_accepted: Literal[True]
    health_confirmed: Literal[True]
    plan_item_id: UUID | None = None


class OrderOutput(BaseModel):
    id: UUID
    order_number: str
    product_id: int
    product_name: str
    category: str
    insurer: str
    member_id: int
    insured_name: str
    holder_name: str
    holder_phone: str
    premium_amount: float
    coverage_amount: float
    status: Literal["pending_payment", "paid", "cancelled"]
    created_at: datetime
    is_demo: Literal[True] = True
    policy_id: UUID | None = None
    plan_item_id: UUID | None = None

