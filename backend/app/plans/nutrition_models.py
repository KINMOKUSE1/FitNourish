from datetime import date
from decimal import Decimal
from uuid import UUID, uuid4

from sqlalchemy import (
    Date,
    ForeignKey,
    ForeignKeyConstraint,
    Numeric,
    String,
    UniqueConstraint,
)
from sqlalchemy.orm import Mapped, mapped_column

from app.models import Base


class NutritionDay(Base):
    __tablename__ = "nutrition_days"
    __table_args__ = (
        ForeignKeyConstraint(
            ["version_id", "student_id"],
            ["plan_versions.id", "plan_versions.student_id"],
            name="nutrition_version_student",
        ),
        UniqueConstraint("version_id", "day", name="nutrition_version_day"),
    )
    id: Mapped[UUID] = mapped_column(primary_key=True, default=uuid4)
    version_id: Mapped[UUID] = mapped_column(index=True)
    student_id: Mapped[UUID] = mapped_column(ForeignKey("accounts.id"), index=True)
    day: Mapped[date] = mapped_column(Date)
    energy_kcal: Mapped[Decimal] = mapped_column(Numeric(12, 4))
    protein_g: Mapped[Decimal] = mapped_column(Numeric(12, 4))
    fat_g: Mapped[Decimal] = mapped_column(Numeric(12, 4))
    carbohydrate_g: Mapped[Decimal] = mapped_column(Numeric(12, 4))


class MealSlot(Base):
    __tablename__ = "meal_slots"
    __table_args__ = (
        UniqueConstraint("nutrition_day_id", "ordinal", name="meal_day_order"),
    )
    id: Mapped[UUID] = mapped_column(primary_key=True, default=uuid4)
    nutrition_day_id: Mapped[UUID] = mapped_column(
        ForeignKey("nutrition_days.id"), index=True
    )
    ordinal: Mapped[int]
    name: Mapped[str] = mapped_column(String(200))


class MealItem(Base):
    __tablename__ = "meal_items"
    __table_args__ = (
        UniqueConstraint("meal_slot_id", "ordinal", name="meal_item_order"),
    )
    id: Mapped[UUID] = mapped_column(primary_key=True, default=uuid4)
    meal_slot_id: Mapped[UUID] = mapped_column(ForeignKey("meal_slots.id"), index=True)
    ordinal: Mapped[int]
    food_version_id: Mapped[UUID] = mapped_column(ForeignKey("food_versions.id"))
    grams: Mapped[Decimal] = mapped_column(Numeric(9, 2))
