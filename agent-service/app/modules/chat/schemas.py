from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field, model_validator

from app.agents.schemas import PlanDecision


class ChatRequest(BaseModel):
    """基础对话请求"""

    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)

    thread_id: UUID
    message: str | None = Field(default=None, min_length=1, max_length=20000)
    decision: PlanDecision | None = None

    @model_validator(mode="after")
    def exactly_one_input(self):
        if (self.message is None) == (self.decision is None):
            raise ValueError("请提供 message 或 decision，且只能提供其中一个")
        return self
