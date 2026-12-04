from langgraph.checkpoint.postgres.aio import AsyncPostgresSaver
from psycopg.rows import dict_row
from psycopg_pool import AsyncConnectionPool

from app.core.config import settings
from app.core.logging import get_logger

logger = get_logger(__name__)

# 0.创建checkpointer专用连接池
checkpoint_pool = None


async def init_checkpointer() -> AsyncPostgresSaver:
    """初始化checkpointer"""

    global checkpoint_pool
    if checkpoint_pool is None:
        checkpoint_pool = AsyncConnectionPool(
            conninfo=settings.db.checkpoint_url, min_size=1, max_size=5, timeout=10,
            kwargs={"autocommit": True, "prepare_threshold": 0, "row_factory": dict_row},
            open=False,
        )
    try:
        await checkpoint_pool.open()
        await checkpoint_pool.wait(timeout=10)
        checkpointer = AsyncPostgresSaver(checkpoint_pool)
        await checkpointer.setup()
    except Exception:
        await close_checkpointer()
        raise
    logger.info("Checkpointer初始化成功~✅️")
    return checkpointer


async def close_checkpointer() -> None:
    """关闭Checkpointer连接池"""
    global checkpoint_pool
    if checkpoint_pool is not None:
        await checkpoint_pool.close()
        checkpoint_pool = None
    logger.info("Checkpointer连接池已关闭")
