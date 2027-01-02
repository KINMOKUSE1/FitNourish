from datetime import datetime
from uuid import UUID, uuid4

from sqlalchemy import (
    CheckConstraint,
    DateTime,
    ForeignKey,
    ForeignKeyConstraint,
    Index,
    String,
    Text,
    UniqueConstraint,
    func,
    text,
)
from sqlalchemy.orm import Mapped, mapped_column

from app.models import Base


class FeedbackThread(Base):
    __tablename__ = "feedback_threads"
    __table_args__ = (
        CheckConstraint(
            "(workout_log_id IS NULL) <> (meal_log_id IS NULL)",
            name="feedback_one_source",
        ),
        ForeignKeyConstraint(
            ["workout_log_id", "relationship_id"],
            ["workout_logs.id", "workout_logs.relationship_id"],
            name="feedback_workout_relation",
        ),
        ForeignKeyConstraint(
            ["meal_log_id", "relationship_id"],
            ["meal_logs.id", "meal_logs.relationship_id"],
            name="feedback_meal_relation",
        ),
    )
    id: Mapped[UUID] = mapped_column(primary_key=True, default=uuid4)
    relationship_id: Mapped[UUID] = mapped_column(
        ForeignKey("coaching_relationships.id")
    )
    workout_log_id: Mapped[UUID | None] = mapped_column(unique=True)
    meal_log_id: Mapped[UUID | None] = mapped_column(unique=True)


class Conversation(Base):
    __tablename__ = "conversations"
    __table_args__ = (
        Index(
            "one_private_conversation",
            "relationship_id",
            unique=True,
            postgresql_where=text("feedback_thread_id IS NULL"),
        ),
    )
    id: Mapped[UUID] = mapped_column(primary_key=True, default=uuid4)
    relationship_id: Mapped[UUID] = mapped_column(
        ForeignKey("coaching_relationships.id"), index=True
    )
    feedback_thread_id: Mapped[UUID | None] = mapped_column(
        ForeignKey("feedback_threads.id"), unique=True
    )
    student_name: Mapped[str] = mapped_column(String(100))
    coach_name: Mapped[str] = mapped_column(String(100))
    last_seq: Mapped[int] = mapped_column(default=0)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now()
    )


class Message(Base):
    __tablename__ = "messages"
    __table_args__ = (
        UniqueConstraint("conversation_id", "seq", name="conversation_message_seq"),
        UniqueConstraint(
            "sender_id", "client_message_id", name="sender_client_message"
        ),
        CheckConstraint("seq > 0 AND length(trim(body)) > 0", name="message_content"),
    )
    id: Mapped[UUID] = mapped_column(primary_key=True, default=uuid4)
    conversation_id: Mapped[UUID] = mapped_column(
        ForeignKey("conversations.id"), index=True
    )
    sender_id: Mapped[UUID] = mapped_column(ForeignKey("accounts.id"))
    client_message_id: Mapped[UUID]
    seq: Mapped[int]
    body: Mapped[str] = mapped_column(Text)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now()
    )


class ReadPosition(Base):
    __tablename__ = "read_positions"
    __table_args__ = (
        CheckConstraint("last_seq >= 0", name="read_position_nonnegative"),
    )
    conversation_id: Mapped[UUID] = mapped_column(
        ForeignKey("conversations.id"), primary_key=True
    )
    reader_id: Mapped[UUID] = mapped_column(ForeignKey("accounts.id"), primary_key=True)
    last_seq: Mapped[int] = mapped_column(default=0)
