from datetime import date, datetime
from decimal import Decimal
from uuid import UUID, uuid4

from sqlalchemy import (
    CheckConstraint,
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
from sqlalchemy.dialects.postgresql import DATERANGE, JSONB, ExcludeConstraint, Range
from sqlalchemy.orm import Mapped, mapped_column

from app.models import Base


class PlanVersion(Base):
    __tablename__ = "plan_versions"
    __table_args__ = (
        UniqueConstraint("id", "student_id", name="plan_version_student"),
        UniqueConstraint("id", "student_id", "kind", name="plan_version_context"),
        ForeignKeyConstraint(
            ["relationship_id", "student_id"],
            ["coaching_relationships.id", "coaching_relationships.student_id"],
            name="plan_version_relationship_student",
        ),
        CheckConstraint("original_end >= original_start", name="plan_version_dates"),
    )
    id: Mapped[UUID] = mapped_column(primary_key=True, default=uuid4)
    draft_id: Mapped[UUID] = mapped_column(ForeignKey("plan_drafts.id"), unique=True)
    student_id: Mapped[UUID] = mapped_column(ForeignKey("accounts.id"), index=True)
    relationship_id: Mapped[UUID] = mapped_column(index=True)
    kind: Mapped[str] = mapped_column(String(16))
    name: Mapped[str] = mapped_column(String(200))
    original_start: Mapped[date] = mapped_column(Date)
    original_end: Mapped[date] = mapped_column(Date)
    profile_snapshot: Mapped[dict] = mapped_column(JSONB)
    content_snapshot: Mapped[dict] = mapped_column(JSONB)
    risk_acknowledgement: Mapped[str | None] = mapped_column(Text)
    published_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now()
    )


class PlanWindow(Base):
    __tablename__ = "plan_windows"
    __table_args__ = (
        ForeignKeyConstraint(
            ["version_id", "student_id", "kind"],
            ["plan_versions.id", "plan_versions.student_id", "plan_versions.kind"],
            name="plan_window_context",
        ),
        ExcludeConstraint(
            ("student_id", "="),
            ("kind", "="),
            ("effective_days", "&&"),
            name="non_overlapping_plans",
            using="gist",
        ),
        CheckConstraint("NOT isempty(effective_days)", name="plan_window_not_empty"),
    )
    version_id: Mapped[UUID] = mapped_column(primary_key=True)
    student_id: Mapped[UUID] = mapped_column(index=True)
    kind: Mapped[str] = mapped_column(String(16))
    effective_days: Mapped[Range[date]] = mapped_column(DATERANGE)


class WorkoutSlot(Base):
    __tablename__ = "workout_slots"
    __table_args__ = (
        ForeignKeyConstraint(
            ["version_id", "student_id"],
            ["plan_versions.id", "plan_versions.student_id"],
            name="workout_version_student",
        ),
        UniqueConstraint("version_id", "day", "ordinal", name="workout_day_order"),
    )
    id: Mapped[UUID] = mapped_column(primary_key=True, default=uuid4)
    version_id: Mapped[UUID] = mapped_column(index=True)
    student_id: Mapped[UUID] = mapped_column(ForeignKey("accounts.id"), index=True)
    day: Mapped[date] = mapped_column(Date)
    ordinal: Mapped[int]
    title: Mapped[str] = mapped_column(String(200))


class PrescribedSet(Base):
    __tablename__ = "prescribed_sets"
    __table_args__ = (
        UniqueConstraint(
            "slot_id", "exercise_order", "set_no", name="prescribed_set_order"
        ),
    )
    id: Mapped[UUID] = mapped_column(primary_key=True, default=uuid4)
    slot_id: Mapped[UUID] = mapped_column(ForeignKey("workout_slots.id"), index=True)
    exercise_version_id: Mapped[UUID] = mapped_column(
        ForeignKey("exercise_versions.id")
    )
    exercise_order: Mapped[int]
    set_no: Mapped[int]
    target_kg: Mapped[Decimal | None] = mapped_column(Numeric(7, 2))
    target_reps: Mapped[int | None]
    target_seconds: Mapped[int | None]
    rest_seconds: Mapped[int]


class PlanEvent(Base):
    __tablename__ = "plan_events"
    id: Mapped[UUID] = mapped_column(primary_key=True, default=uuid4)
    version_id: Mapped[UUID] = mapped_column(ForeignKey("plan_versions.id"), index=True)
    actor_id: Mapped[UUID] = mapped_column(ForeignKey("accounts.id"))
    action: Mapped[str] = mapped_column(String(32))
    previous_days: Mapped[Range[date] | None] = mapped_column(DATERANGE)
    new_days: Mapped[Range[date] | None] = mapped_column(DATERANGE)
    occurred_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now()
    )
