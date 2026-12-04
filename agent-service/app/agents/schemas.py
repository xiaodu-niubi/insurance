
from typing import Annotated, Any, Literal

from langgraph.graph import MessagesState
from pydantic import BaseModel, ConfigDict, Field

AdditionalInfo = dict[str, Any]


def merge_info(left: AdditionalInfo, right: AdditionalInfo) -> AdditionalInfo:
    """合并同一次回答的工具结果，不修改已有 checkpoint 中的对象。"""
    merged = dict(left)
    for key, value in right.items():
        previous = merged.get(key)
        if isinstance(previous, dict) and isinstance(value, dict):
            merged[key] = {**previous, **value}
        elif isinstance(previous, list) and isinstance(value, list):
            merged[key] = previous + [item for item in value if item not in previous]
        else:
            merged[key] = value
    return merged


def merge_additional_info(
    left: dict[str, AdditionalInfo], right: dict[str, AdditionalInfo]
) -> dict[str, AdditionalInfo]:
    merged = dict(left)
    for message_id, info in right.items():
        merged[message_id] = merge_info(merged.get(message_id, {}), info)
    return merged


class PlanDecision(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)

    action: Literal["approve", "reject"]
    reject_reason: str | None = Field(default=None, max_length=2000)
    interrupt_id: str | None = Field(default=None, min_length=1, max_length=200)

# 路由意图常量
Intent = Literal[
    "chitchat",
    "recommendation_plan",
    "claim",
    "human_handoff",
    "fallback",
]


class RouteResult(BaseModel):
    """意图识别结果"""

    intent: Intent = Field(description="本轮消息应该进入的工作流")
    reason: str = Field(description="判断该意图的理由")


class InsuranceAgentState(MessagesState):
    """保险顾问主Graph状态"""

    previous_workflow: Intent
    active_workflow: Intent
    additional_info: Annotated[dict[str, AdditionalInfo], merge_additional_info]
