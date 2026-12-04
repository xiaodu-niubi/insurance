"""延迟创建知识库连接，导入业务模块时不连接 Milvus/Ollama。"""

from threading import RLock

_lock = RLock()
_vector_store = None
_retriever = None
_pipeline = None


def get_vector_store():
    global _vector_store
    with _lock:
        if _vector_store is None:
            from langchain_milvus import BM25BuiltInFunction, Milvus
            from langchain_ollama import OllamaEmbeddings
            from app.core.config import settings
            _vector_store = Milvus(
                embedding_function=OllamaEmbeddings(model="qwen3-embedding:0.6b", dimensions=1024),
                collection_name="insurance_collection",
                builtin_function=BM25BuiltInFunction(analyzer_params={"type": "chinese"}),
                vector_field=["dense", "sparse"],
                connection_args={"uri": settings.rag.milvus_url, "timeout": 10},
                auto_id=True,
                consistency_level="Strong",
            )
        return _vector_store


def get_retriever():
    global _retriever
    with _lock:
        if _retriever is None:
            from app.rag.retriever import ParentChunkRetriever
            _retriever = ParentChunkRetriever(get_vector_store())
        return _retriever


def get_pipeline():
    global _pipeline
    with _lock:
        if _pipeline is None:
            from app.core.config import settings
            if not settings.rag.mineru_token or not settings.llm.api_key:
                raise ValueError("构建知识库需要配置 MINERU_TOKEN 和 DEEPSEEK_API_KEY")
            from app.rag.pipeline import RAGPipeline
            _pipeline = RAGPipeline(get_vector_store())
        return _pipeline


def close_rag() -> None:
    global _vector_store, _retriever, _pipeline
    with _lock:
        try:
            if _pipeline is not None:
                _pipeline.close()
        finally:
            if _vector_store is not None:
                _vector_store.client.close()
            _vector_store = _retriever = _pipeline = None


def __getattr__(name):
    if name == "retriever":
        return get_retriever()
    if name == "pipeline":
        return get_pipeline()
    raise AttributeError(name)
