from sqlalchemy import delete, func
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select
from app.rag.models import ParentChunk, RAGDocument
from sqlalchemy.dialects.postgresql import insert
from uuid import uuid4


class ParentChunkRepository:

    def __init__(self, session: AsyncSession):
        self.session = session

    async def delete_by_product_id(self, product_id: int) -> None:
        await self.session.execute(
            delete(ParentChunk).where(
                ParentChunk.product_id == product_id
            )
        )

    def add_all(self, parent_chunks: list[ParentChunk]) -> None:
        self.session.add_all(parent_chunks)

    async def list_by_ids(self, ids: list[str]) -> list[ParentChunk]:
        result = await self.session.scalars(
            select(ParentChunk).where(ParentChunk.id.in_(ids))
        )
        return result.all()

    async def active_parent_ids(self, product_id: int) -> list[str]:
        ids = await self.session.scalar(select(RAGDocument.parent_ids).where(RAGDocument.product_id == product_id))
        return [str(value) for value in ids or []]

    async def activate(self, product_id: int, parent_ids) -> None:
        statement = insert(RAGDocument).values(product_id=product_id, generation_id=uuid4(), parent_ids=parent_ids)
        await self.session.execute(statement.on_conflict_do_update(index_elements=[RAGDocument.product_id],
            set_={"generation_id": statement.excluded.generation_id, "parent_ids": statement.excluded.parent_ids, "updated_at": func.now()}))
