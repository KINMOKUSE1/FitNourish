from datetime import date, datetime
from uuid import UUID, uuid4

from sqlalchemy import Date, DateTime, ForeignKey, Index, String, func, text
from sqlalchemy.orm import Mapped, mapped_column

from app.models import Base


class Photo(Base):
    __tablename__ = "photos"
    __table_args__ = (
        Index(
            "photo_day_angle",
            "student_id",
            "taken_on",
            "angle",
            unique=True,
            postgresql_where=text("deleted_at IS NULL"),
        ),
    )
    id: Mapped[UUID] = mapped_column(primary_key=True, default=uuid4)
    student_id: Mapped[UUID] = mapped_column(ForeignKey("accounts.id"), index=True)
    relationship_id: Mapped[UUID | None] = mapped_column(
        ForeignKey("coaching_relationships.id")
    )
    taken_on: Mapped[date] = mapped_column(Date)
    angle: Mapped[str] = mapped_column(String(8))
    width: Mapped[int]
    height: Mapped[int]
    deleted_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now()
    )


class PhotoGrant(Base):
    __tablename__ = "photo_grants"
    photo_id: Mapped[UUID] = mapped_column(ForeignKey("photos.id"), primary_key=True)
    relationship_id: Mapped[UUID] = mapped_column(
        ForeignKey("coaching_relationships.id"), primary_key=True
    )
    granted_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now()
    )
    revoked_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
