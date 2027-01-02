from datetime import date, datetime
from decimal import Decimal
from uuid import UUID, uuid4

from sqlalchemy import (
    Date,
    DateTime,
    ForeignKey,
    ForeignKeyConstraint,
    Numeric,
    String,
    Text,
    UniqueConstraint,
    func,
)
from sqlalchemy.orm import Mapped, mapped_column

from app.models import Base


class WorkoutLog(Base):
    __tablename__ = "workout_logs"
    __table_args__ = (
        UniqueConstraint("id", "relationship_id", name="workout_original_relation"),
    )
    id: Mapped[UUID] = mapped_column(primary_key=True, default=uuid4)
    student_id: Mapped[UUID] = mapped_column(ForeignKey("accounts.id"), index=True)
    relationship_id: Mapped[UUID | None] = mapped_column(
        ForeignKey("coaching_relationships.id")
    )
    slot_id: Mapped[UUID | None] = mapped_column(
        ForeignKey("workout_slots.id"), unique=True
    )
    performed_on: Mapped[date] = mapped_column(Date, index=True)
    title: Mapped[str] = mapped_column(String(200))
    status: Mapped[str] = mapped_column(String(16), default="in_progress")
    revision: Mapped[int] = mapped_column(default=1)
    notes: Mapped[str] = mapped_column(Text, default="")
    removed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    started_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now()
    )
    ended_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now()
    )


class WorkoutExercise(Base):
    __tablename__ = "workout_exercises"
    workout_log_id: Mapped[UUID] = mapped_column(
        ForeignKey("workout_logs.id"), primary_key=True
    )
    ordinal: Mapped[int] = mapped_column(primary_key=True)
    exercise_version_id: Mapped[UUID] = mapped_column(
        ForeignKey("exercise_versions.id")
    )
    expected_sets: Mapped[int]


class SetLog(Base):
    __tablename__ = "set_logs"
    __table_args__ = (
        ForeignKeyConstraint(
            ["workout_log_id", "exercise_order"],
            ["workout_exercises.workout_log_id", "workout_exercises.ordinal"],
            name="set_log_exercise",
        ),
    )
    workout_log_id: Mapped[UUID] = mapped_column(primary_key=True)
    exercise_order: Mapped[int] = mapped_column(primary_key=True)
    set_no: Mapped[int] = mapped_column(primary_key=True)
    kg: Mapped[Decimal | None] = mapped_column(Numeric(7, 2))
    reps: Mapped[int | None]
    seconds: Mapped[int | None]
