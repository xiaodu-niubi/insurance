from decimal import Decimal
from uuid import UUID, uuid4

from sqlalchemy import BigInteger, Boolean, ForeignKey, Numeric, String, text
from sqlalchemy.dialects.postgresql import ARRAY, JSONB, UUID as PGUUID
from sqlalchemy.orm import Mapped, mapped_column

from app.common.models import Base, CreateAtMixin, UpdateAtMixin


class Order(Base, CreateAtMixin, UpdateAtMixin):
    """复用 orders；新自助订单以 is_demo 标识，与智能体记录隔离。"""

    __tablename__ = "orders"

    id: Mapped[UUID] = mapped_column(PGUUID(as_uuid=True), primary_key=True, default=uuid4)
    user_id: Mapped[int] = mapped_column(BigInteger, ForeignKey("users.id"))
    order_number: Mapped[str] = mapped_column(String(40), unique=True)
    items: Mapped[list] = mapped_column(JSONB)
    quote_ids: Mapped[list[UUID]] = mapped_column(ARRAY(PGUUID(as_uuid=True)), default=list, server_default=text("'{}'"))
    total_premium: Mapped[Decimal] = mapped_column(Numeric(14, 2))
    status: Mapped[str] = mapped_column(String(30), default="pending_payment", server_default="pending_payment")
    quote_id: Mapped[UUID | None] = mapped_column(PGUUID(as_uuid=True), ForeignKey("premium_quotes.id"), unique=True)
    member_id: Mapped[int | None] = mapped_column(BigInteger, ForeignKey("family_members.id"))
    is_demo: Mapped[bool] = mapped_column(Boolean, default=False, server_default=text("false"))
    plan_item_id: Mapped[UUID | None] = mapped_column(PGUUID(as_uuid=True), ForeignKey("insurance_plan_items.id"))

