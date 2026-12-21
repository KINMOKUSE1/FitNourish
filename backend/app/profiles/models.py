from datetime import date, datetime
from decimal import Decimal
from uuid import UUID, uuid4

from sqlalchemy import (
    CheckConstraint,
    Date,
    DateTime,
    ForeignKey,
    Numeric,
    String,
    Text,
    func,
)
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import Mapped, mapped_column

from app.models import Base


class StudentProfile(Base):
    __tablename__ = "student_profiles"
    __table_args__ = (CheckConstraint("revision > 0", name="profile_revision"),)
    student_id: Mapped[UUID] = mapped_column(
        ForeignKey("accounts.id"), primary_key=True
    )
    display_name: Mapped[str | None] = mapped_column(String(100))
    birth_date: Mapped[date | None] = mapped_column(Date)
    sex: Mapped[str | None] = mapped_column(String(20))
    height_cm: Mapped[Decimal | None] = mapped_column(Numeric(6, 2))
    primary_goal: Mapped[str | None] = mapped_column(String(200))
    target_weight_kg: Mapped[Decimal | None] = mapped_column(Numeric(7, 2))
    goal_deadline: Mapped[date | None] = mapped_column(Date)
    other_goals: Mapped[str | None] = mapped_column(Text)
    training: Mapped[dict] = mapped_column(JSONB, default=dict)
    diet: Mapped[dict] = mapped_column(JSONB, default=dict)
    limitations: Mapped[dict] = mapped_column(JSONB, default=dict)
    resume_step: Mapped[str] = mapped_column(String(16), default="basic")
    revision: Mapped[int] = mapped_column(default=1)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now()
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now()
    )


class Measurement(Base):
    __tablename__ = "measurements"
    __table_args__ = (
        CheckConstraint("value >= 0", name="measurement_nonnegative"),
        CheckConstraint(
            "metric IN ('weight_kg', 'body_fat_percent', "
            "'waist_cm', 'hip_cm', 'chest_cm')",
            name="measurement_metric",
        ),
    )
    id: Mapped[UUID] = mapped_column(primary_key=True, default=uuid4)
    student_id: Mapped[UUID] = mapped_column(ForeignKey("accounts.id"), index=True)
    metric: Mapped[str] = mapped_column(String(32))
    value: Mapped[Decimal] = mapped_column(Numeric(8, 2))
    measured_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    revision: Mapped[int] = mapped_column(default=1, server_default="1")
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now()
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now()
    )


class CoachNote(Base):
    __tablename__ = "coach_notes"
    __table_args__ = (CheckConstraint("revision > 0", name="note_revision"),)
    relationship_id: Mapped[UUID] = mapped_column(
        ForeignKey("coaching_relationships.id"), primary_key=True
    )
    author_id: Mapped[UUID] = mapped_column(ForeignKey("accounts.id"))
    body: Mapped[str] = mapped_column(Text)
    revision: Mapped[int] = mapped_column(default=1)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now()
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now()
    )


class ProfileSuggestion(Base):
    __tablename__ = "profile_suggestions"
    id: Mapped[UUID] = mapped_column(primary_key=True, default=uuid4)
    relationship_id: Mapped[UUID] = mapped_column(
        ForeignKey("coaching_relationships.id"), index=True
    )
    body: Mapped[str] = mapped_column(Text)
    step: Mapped[str | None] = mapped_column(String(16))
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now()
    )
