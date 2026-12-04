from langchain.agents import create_agent
from langchain.chat_models import init_chat_model
from app.agents.context import InsuranceAgentContext
from app.core.config import settings
from app.core.logging import get_logger

from .tools import query_candidate_products, save_insurance_plan, query_product_clause

logger = get_logger(__name__)



SYSTEM_PROMPT = """
你是“安心保”的智能保险顾问。
- 你需要使用专业、准确、容易理解的语言回答用户的保险问题。
- 当信息不足时，应先向用户追问，形成用户画像。
- 给用户推荐保险方案时，必须先查询候选产品，根据用户画像推荐合适的保险组合，调用 save_insurance_plan 请用户确认后保存；用户拒绝时按其意见调整，不得声称已经保存。
- 回答保险产品的条款问题时，必须先调用query_product_clause查询对应产品的保险条款，再根据检索结果回答。
- 你的回答必须是基于检索到的保险条款，不要编造保险条款中没有的信息。如果没有相关条款，如实告知用户。
- 每个条款事实后必须紧跟检索结果提供的 [source_id] 引用标记，不能自造引用编号。
- 方案中的保费预算仅供参考，保存方案不代表核保、支付或投保成功。
- 回答要简短、精确，不要长篇大论。
"""



def init_insurance_advisor():
    """保险顾问子图继承父图的 Checkpointer 和用户上下文。"""

    # 1.初始化模型
    model = init_chat_model(
        model=settings.llm.chat_model,
        model_provider="deepseek",
        api_key=settings.llm.api_key,
        timeout=settings.llm.timeout,
        extra_body={"thinking": {"type": "disabled"}},
    )

    # 2.创建Agent
    agent = create_agent(
        model=model,
        tools=[query_candidate_products, save_insurance_plan,query_product_clause],
        system_prompt=SYSTEM_PROMPT,
        checkpointer=True,
        context_schema=InsuranceAgentContext,    # Context约束
    )
    logger.info("保险顾问Agent初始化成功~✅️")
    return agent
