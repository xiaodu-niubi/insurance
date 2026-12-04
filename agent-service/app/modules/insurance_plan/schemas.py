from decimal import Decimal
from datetime import date
from typing import Literal

from pydantic import AliasChoices, BaseModel, ConfigDict, Field, model_validator
from app.common.business import today


class InsuredProfile(BaseModel):
    model_config = ConfigDict(extra="allow", populate_by_name=True)
    age: int | None = Field(default=None, ge=0, le=120)
    birth_date: date | None = None
    gender: Literal["male", "female"] | None = None
    member_id: int | None = Field(default=None, gt=0)
    annual_budget: Decimal | None = Field(default=None, gt=0, max_digits=14, decimal_places=2,
        validation_alias=AliasChoices("annual_budget", "budget", "annual_premium_budget"))

    @model_validator(mode="after")
    def valid_age(self):
        if self.birth_date:
            current = today()
            actual = current.year - self.birth_date.year - ((current.month, current.day) < (self.birth_date.month, self.birth_date.day))
            if self.birth_date > current or actual > 120 or self.age is not None and actual != self.age:
                raise ValueError("年龄与出生日期不一致，或出生日期超出范围")
        return self


class InsurancePlanItemCreate(BaseModel):
    """保险方案项"""

    product_id: int = Field(gt=0)
    product_name: str = Field(min_length=1, max_length=300, description="产品的名称")
    category: Literal["medical", "critical_illness", "life", "accident"]
    priority: int = Field(default=1, ge=1)
    recommendation_reason: str | None = None
    annual_premium_budget: Decimal | None = Field(default=None, ge=0, description="该产品的最低保费")


class InsurancePlanCreate(BaseModel):
    """保险方案"""

    plan_name: str = Field(min_length=1, max_length=120)
    summary: str | None = None
    insured_profile: InsuredProfile = Field(default_factory=InsuredProfile)
    items: list[InsurancePlanItemCreate] = Field(min_length=1, max_length=12)

    @model_validator(mode="after")
    def unique_products(self):
        if len({item.product_id for item in self.items}) != len(self.items):
            raise ValueError("同一方案不能重复添加同一产品")
        return self
