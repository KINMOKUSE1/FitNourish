from datetime import date, datetime
from decimal import Decimal
from uuid import UUID, uuid4

from sqlalchemy import (
    Date,
    DateTime,
    ForeignKey,
    Numeric,
    String,
    UniqueConstraint,
    func,
)
from sqlalchemy.orm import Mapped, mapped_column

from app.models import Base


class MealLog(Base):
    __tablename__ = "meal_logs"
    __table_args__ = (
        UniqueConstraint("id", "relationship_id", name="meal_original_relation"),
    )
    id: Mapped[UUID] = mapped_column(primary_key=True)
    student_id: Mapped[UUID] = mapped_column(ForeignKey("accounts.id"), index=True)
    relationship_id: Mapped[UUID | None] = mapped_column(
        ForeignKey("coaching_relationships.id")
    )
    meal_slot_id: Mapped[UUID | None] = mapped_column(
        ForeignKey("meal_slots.id"), unique=True
    )
    eaten_on: Mapped[date] = mapped_column(Date, index=True)
    name: Mapped[str] = mapped_column(String(200))
    status: Mapped[str] = mapped_column(String(16))
    revision: Mapped[int] = mapped_column(default=1)
    removed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now()
    )


class IntakeItem(Base):
    __tablename__ = "intake_items"
    __table_args__ = (
        UniqueConstraint("meal_log_id", "ordinal", name="intake_item_order"),
    )
    id: Mapped[UUID] = mapped_column(primary_key=True, default=uuid4)
    meal_log_id: Mapped[UUID] = mapped_column(ForeignKey("meal_logs.id"), index=True)
    ordinal: Mapped[int]
    food_version_id: Mapped[UUID] = mapped_column(ForeignKey("food_versions.id"))
    grams: Mapped[Decimal] = mapped_column(Numeric(9, 2))


class NutritionConfirmation(Base):
    __tablename__ = "nutrition_confirmations"
    student_id: Mapped[UUID] = mapped_column(
        ForeignKey("accounts.id"), primary_key=True
    )
    day: Mapped[date] = mapped_column(Date, primary_key=True)
    basis: Mapped[str] = mapped_column(String(64))
    confirmed_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now()
    )
