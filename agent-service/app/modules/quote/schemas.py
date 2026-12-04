from datetime import datetime
from typing import Literal
from uuid import UUID

from pydantic import BaseModel, Field

from app.common.business import Input


class QuoteInput(Input):
    product_id: int = Field(gt=0)
    member_id: int = Field(gt=0)
    coverage_amount: Literal[100000, 300000, 500000, 1000000] = 300000
    has_social_security: bool = True


class QuoteOutput(BaseModel):
    id: UUID
    product_id: int
    member_id: int
    insured_name: str
    premium_amount: float
    coverage_amount: int
    has_social_security: bool
    expires_at: datetime
    pricing_mode: Literal["demo_formula"] = "demo_formula"
    is_demo: Literal[True] = True

