from datetime import date, datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, field_validator

from app.common.business import Input, today


class MemberInput(Input):
    name: str = Field(min_length=1, max_length=40)
    relation: Literal["self", "spouse", "child", "parent", "other"]
    birth_date: date
    gender: Literal["male", "female"]

    @field_validator("birth_date")
    @classmethod
    def valid_birthday(cls, value: date) -> date:
        current = today()
        if value > current or (current - value).days > 120 * 366:
            raise ValueError("出生日期需在过去120年内，不能是未来日期")
        return value


class MemberResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    name: str
    relation: Literal["self", "spouse", "child", "parent", "other"]
    birth_date: date
    gender: Literal["male", "female"]
    created_at: datetime
