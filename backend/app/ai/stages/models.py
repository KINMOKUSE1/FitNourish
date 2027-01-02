from datetime import datetime
from uuid import UUID, uuid4

from sqlalchemy import DateTime, ForeignKey, String, func
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import Mapped, mapped_column

from app.models import Base


class StageReview(Base):
    __tablename__ = "stage_reviews"
    id: Mapped[UUID] = mapped_column(primary_key=True, default=uuid4)
    student_id: Mapped[UUID] = mapped_column(ForeignKey("accounts.id"), index=True)
    relationship_id: Mapped[UUID] = mapped_column(
        ForeignKey("coaching_relationships.id")
    )
    author_id: Mapped[UUID] = mapped_column(ForeignKey("accounts.id"))
    days: Mapped[int]
    state: Mapped[str] = mapped_column(String(16), default="preview")
    payload: Mapped[dict] = mapped_column(JSONB)
    mode: Mapped[str | None] = mapped_column(String(16))
    data_consent: Mapped[str | None] = mapped_column(String(16))
    proposal: Mapped[dict | None] = mapped_column(JSONB)
    problem: Mapped[dict | None] = mapped_column(JSONB)
    model: Mapped[str | None] = mapped_column(String(200))
    usage: Mapped[dict | None] = mapped_column(JSONB)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now()
    )
