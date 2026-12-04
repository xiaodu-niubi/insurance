from decimal import Decimal
import json
import asyncio
from uuid import NAMESPACE_URL, uuid5
from typing import Annotated

from langchain.tools import ToolRuntime, tool
from langgraph.config import get_stream_writer
from langgraph.types import interrupt
from pydantic import Field

from fastapi.encoders import jsonable_encoder
from fastapi import HTTPException
from app.agents.context import InsuranceAgentContext
from app.agents.schemas import PlanDecision
from app.infra.database import AsyncSessionFactory
from app.modules.insurance_plan.schemas import InsurancePlanCreate
from app.modules.insurance_plan.service import InsurancePlanService
from app.modules.product.service import ProductService
from app.modules.product.schemas import ProductResponse
from app.core.config import settings


def publish_info(info: dict) -> dict:
    """流式发送供页面展示的资料，同时通过工具 artifact 持久保存。"""
    get_stream_writer()({"type": "additional_info", "data": info})
    return {"additional_info": info}


@tool(response_format="content_and_artifact")
async def query_candidate_products(
    categories: list[str],
    premium_min: Decimal | None = None,
    limit_per_category: int = 5,
) -> tuple[str, dict]:
    """根据险种和保费条件查询可用于推荐的候选保险产品。

    当用户咨询具体保险产品或需要保险产品推荐时使用。

    Args:
        categories: 产品分类列表，可选值为 medical、
            critical_illness、life、accident。
        premium_min: 最低保费上限，可选参数，只返回最低保费小于该值的产品。
        limit_per_category: 每个险种最多返回的产品数量，可选参数，默认5。
    """

    async with AsyncSessionFactory() as session:
        service = ProductService(session)
        products = await service.list_candidates(
            categories=categories,
            premium_min=premium_min,
            limit_per_category=limit_per_category,
        )
        data = jsonable_encoder([ProductResponse.model_validate(product) for product in products])
    return json.dumps(data, ensure_ascii=False), publish_info({"candidate_products": data})

@tool(response_format="content_and_artifact")
async def save_insurance_plan(
    plan: InsurancePlanCreate,
    runtime: ToolRuntime[InsuranceAgentContext],
) -> tuple[str, dict]:
    """
    展示当前保险推荐方案，等待用户确认后保存；用户拒绝则继续调整。
    """
    # 确认前只读取产品和成员规则，不写业务记录。
    try:
        async with AsyncSessionFactory() as session:
            plan = await InsurancePlanService(session).validate_plan(runtime.context.user_id, plan)
    except HTTPException as exc:
        return json.dumps({"message": "方案校验未通过，请调整后重新确认", "detail": exc.detail}, ensure_ascii=False), {}
    decision = PlanDecision.model_validate(interrupt({
        "plan": plan.model_dump(mode="json"),
        "confirm_info": "是否确认保存这份保险推荐方案？",
        "action": ["approve", "reject"],
    }))
    if decision.action != "approve":
        return json.dumps({
            "message": "用户取消保存保险方案，请根据意见继续调整",
            "reject_reason": decision.reject_reason,
        }, ensure_ascii=False), {}

    # 同一用户、会话和工具调用使用稳定主键，覆盖 checkpoint 重放和多进程重试。
    key = f"insurance-plan:{runtime.context.user_id}:{runtime.config['configurable']['thread_id']}:{runtime.tool_call_id}"
    try:
        async with AsyncSessionFactory() as session:
            service = InsurancePlanService(session)
            plan_id = await service.create_plan(user_id=runtime.context.user_id, data=plan, plan_id=uuid5(NAMESPACE_URL, key))
            saved = await service.get_plan(plan_id, runtime.context.user_id)
    except HTTPException as exc:
        return json.dumps({"message": "方案未保存，请调整后重新确认", "detail": exc.detail}, ensure_ascii=False), {}

    result = {
        "plan_id": str(plan_id),
        "message": "保险方案保存成功",
    }
    return json.dumps(result, ensure_ascii=False), publish_info({"plan_items": saved["items"]})


@tool(response_format="content_and_artifact")
async def query_product_clause(
        query: str,
        product_id: int,
        k: Annotated[int, Field(ge=1, le=10)] = 3,
) -> tuple[str, dict]:
    """查询指定保险产品的条款内容。

    Args:
        query: 需要从保险条款中查询的问题。
        product_id: 保险产品ID。
        k: 最多召回的条款片段数量，默认3。
    """
    from app.rag import get_retriever
    try:
        async with asyncio.timeout(settings.llm.timeout):
            retriever = await asyncio.to_thread(get_retriever)
            chunks = await retriever.retrieve(query, k, product_id)
    except Exception:
        return "知识库暂时不可用，无法确认具体条款。请如实说明并建议稍后重试，不要编造条款。", {}
    if not chunks:
        return "没有查询到相关保险条款。", {}

    sources = {
        f"ref-{chunk.id}": {
            "source_id": f"ref-{chunk.id}",
            "product_id": chunk.product_id,
            "clause_name": chunk.clause_name,
            "section_path": chunk.section_path,
            "content": chunk.content,
        }
        for chunk in chunks
    }
    content = "\n\n".join(
        f"[{source_id}]\n条款：{source['clause_name']}\n"
        f"章节：{' > '.join(source['section_path'])}\n内容：{source['content']}"
        for source_id, source in sources.items()
    )
    return content, publish_info({"clause_sources": sources})
