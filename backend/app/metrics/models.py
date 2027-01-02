from datetime import date, datetime
from decimal import Decimal
from uuid import UUID, uuid4

from sqlalchemy import (
    Date,
    DateTime,
    ForeignKey,
    Index,
    Numeric,
    String,
    Text,
    func,
    text,
)
from sqlalchemy.orm import Mapped, mapped_column

from app.models import Base


class Goal(Base):
    __tablename__ = "goals"
    __table_args__ = (
        Index(
            "one_current_goal",
            "student_id",
            unique=True,
            postgresql_where=text("ended_at IS NULL"),
        ),
    )
    id: Mapped[UUID] = mapped_column(primary_key=True, default=uuid4)
    student_id: Mapped[UUID] = mapped_column(ForeignKey("accounts.id"), index=True)
    primary_goal: Mapped[str] = mapped_column(String(200))
    baseline_kg: Mapped[Decimal | None] = mapped_column(Numeric(7, 2))
    target_kg: Mapped[Decimal | None] = mapped_column(Numeric(7, 2))
    starts_on: Mapped[date] = mapped_column(Date)
    deadline: Mapped[date | None] = mapped_column(Date)
    other_goals: Mapped[str | None] = mapped_column(Text)
    ended_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now()
    )
