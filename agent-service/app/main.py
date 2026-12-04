from contextlib import asynccontextmanager
from urllib.parse import urlsplit

import uvicorn
from fastapi import FastAPI, Request
from fastapi.responses import JSONResponse

from app.core.logging import configure_logging,get_logger
from app.core.config import settings
from app.core.exceptions import ApplicationError

#日志配置
configure_logging(settings.logging.level)
#获取日志记录器
logger = get_logger(__name__)

#初始化生命周期钩子
@asynccontextmanager
async def lifespan(app: FastAPI):
    logger.info(f"【{settings.app.name}】应用启动中...")
    from app.infra.database import check_database, close_database
    from app.infra.checkpointer import close_checkpointer
    from app.rag import close_rag
    app.state.agent = None
    try:
        # 1.检查业务数据库连接
        await check_database()
        yield
    finally:
        logger.info("应用关闭中... ")
        # 4.关闭RAG资源
        close_rag()
        # 5.关闭Checkpointer连接池
        await close_checkpointer()
        # 6.关闭SQLAlchemy连接池
        await close_database()

app = FastAPI(
    title=settings.app.name,
    debug=settings.app.debug,
    lifespan=lifespan,
)

from app.modules.product.router import router as product_router
from app.modules.auth.router import router as auth_router
from app.modules.member.router import router as member_router
from app.modules.favorite.router import router as favorite_router
from app.modules.quote.router import router as quote_router
from app.modules.order.router import router as order_router
from app.modules.policy.router import router as policy_router
from app.modules.claim.router import router as claim_router
from app.modules.chat_thread.router import  router as chat_thread_router
from app.modules.chat.router import router as chat_router
from app.modules.insurance_plan.router import router as insurance_plan_router


# 创建 app 后注册路由
app.include_router(product_router)
for router in (auth_router, member_router, favorite_router,
               quote_router, order_router, policy_router,
               claim_router, chat_thread_router, chat_router, insurance_plan_router):
    app.include_router(router)

allowed_origins = {origin.strip() for origin in settings.business.allowed_origins.split(",") if origin.strip()}


@app.middleware("http")
async def business_request_policy(request: Request, call_next):
    if not request.url.path.startswith("/api/"):
        return await call_next(request)
    if request.method in {"POST", "PUT", "PATCH", "DELETE"}:
        origin = request.headers.get("origin")
        if origin and origin not in allowed_origins and urlsplit(origin).netloc != request.headers.get("host"):
            return JSONResponse({"detail": "不允许的请求来源"}, status_code=403)
    response = await call_next(request)
    response.headers["Cache-Control"] = "no-store"
    response.headers["X-Content-Type-Options"] = "nosniff"
    return response


@app.get("/api/health", tags=["运行状态"])
async def health():
    from app.infra.database import check_database
    try:
        await check_database()
    except Exception:
        return JSONResponse({"status": "unavailable", "database": "unavailable"}, status_code=503)
    return {"status": "ok", "database": "ready",
            "advisor": "ready" if getattr(app.state, "agent", None) is not None else "not_initialized"}


# 统一处理异常信息，发现是ChatThreadNotFoundError，返回对应的错误状态码和错误信息
@app.exception_handler(ApplicationError)
def handle_exception(request: Request, exc: ApplicationError):
    logger.error(f"处理异常, 请求路径: {request.url}, 异常信息: {exc}")
    return JSONResponse(
        status_code=exc.status_code,
        content={
            "code": exc.code,
            "message": exc.message
        }
    )


if __name__ == "__main__":
    import sys
    uvicorn.run(
        "app.main:app",
        host=settings.app.host,
        port=settings.app.port,
        reload=False,
        loop= "asyncio:SelectorEventLoop" if sys.platform == "win32" else "auto",
    )
