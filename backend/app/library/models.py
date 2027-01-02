from datetime import datetime
from decimal import Decimal
from uuid import UUID, uuid4

from sqlalchemy import (
    DateTime,
    ForeignKey,
    Index,
    Numeric,
    String,
    Text,
    UniqueConstraint,
    func,
    text,
)
from sqlalchemy.orm import Mapped, mapped_column

from app.models import Base


class LibraryItem(Base):
    __tablename__ = "library_items"
    __table_args__ = (
        Index(
            "food_identity",
            "name_key",
            "state_key",
            unique=True,
            postgresql_where=text("kind = 'food'"),
        ),
    )
    id: Mapped[UUID] = mapped_column(primary_key=True, default=uuid4)
    kind: Mapped[str] = mapped_column(String(16), index=True)
    name_key: Mapped[str] = mapped_column(String(200))
    state_key: Mapped[str] = mapped_column(String(20), default="")
    revision: Mapped[int] = mapped_column(default=1)
    enabled: Mapped[bool] = mapped_column(default=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now()
    )


class ResourceVersion(Base):
    __abstract__ = True
    id: Mapped[UUID] = mapped_column(primary_key=True, default=uuid4)
    item_id: Mapped[UUID] = mapped_column(ForeignKey("library_items.id"), index=True)
    number: Mapped[int]
    name: Mapped[str] = mapped_column(String(200))
    is_demo: Mapped[bool]
    enabled: Mapped[bool]
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now()
    )


class ExerciseVersion(ResourceVersion):
    __tablename__ = "exercise_versions"
    __table_args__ = (
        UniqueConstraint("item_id", "number", name="exercise_version_number"),
    )
    body_part: Mapped[str] = mapped_column(String(200))
    equipment: Mapped[str] = mapped_column(String(200))
    measure_kind: Mapped[str] = mapped_column(String(32))
    instructions: Mapped[str] = mapped_column(Text)


class FoodVersion(ResourceVersion):
    __tablename__ = "food_versions"
    __table_args__ = (
        UniqueConstraint("item_id", "number", name="food_version_number"),
    )
    category: Mapped[str] = mapped_column(String(200))
    state: Mapped[str] = mapped_column(String(20))
    unit: Mapped[str] = mapped_column(String(20))
    energy_kcal: Mapped[Decimal] = mapped_column(Numeric(12, 4))
    protein_g: Mapped[Decimal] = mapped_column(Numeric(12, 4))
    fat_g: Mapped[Decimal] = mapped_column(Numeric(12, 4))
    carbohydrate_g: Mapped[Decimal] = mapped_column(Numeric(12, 4))
    source: Mapped[str] = mapped_column(Text)
