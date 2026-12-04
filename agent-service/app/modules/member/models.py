from datetime import date

from sqlalchemy import BigInteger, CheckConstraint, Date, ForeignKey, Index, String, text
from sqlalchemy.orm import Mapped, mapped_column

from app.common.models import Base, CreateAtMixin


class FamilyMember(Base, CreateAtMixin):
    __tablename__ = "family_members"
    __table_args__ = (
        CheckConstraint("relation IN ('self', 'spouse', 'child', 'parent', 'other')", name="chk_family_members_relation"),
        CheckConstraint("gender IN ('male', 'female')", name="chk_family_members_gender"),
        Index("uq_family_members_self", "user_id", unique=True, postgresql_where=text("relation = 'self'")),
    )

    id: Mapped[int] = mapped_column(BigInteger, primary_key=True)
    user_id: Mapped[int] = mapped_column(BigInteger, ForeignKey("users.id"), index=True)
    name: Mapped[str] = mapped_column(String(40))
    relation: Mapped[str] = mapped_column(String(20))
    birth_date: Mapped[date] = mapped_column(Date)
    gender: Mapped[str] = mapped_column(String(10))
