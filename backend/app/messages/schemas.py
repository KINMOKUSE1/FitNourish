from datetime import date, datetime
from typing import Annotated, Literal
from uuid import UUID

from pydantic import Field, model_validator

from app.profiles.schemas import ProfileFields


class ConversationCreate(ProfileFields):
    relationshipId: UUID | None = None
    workoutLogId: UUID | None = None
    mealLogId: UUID | None = None

    @model_validator(mode="after")
    def one_context(self):
        if self.workoutLogId and self.mealLogId:
            raise ValueError("Choose one record")
        if (
            self.relationshipId is None
            and self.workoutLogId is None
            and self.mealLogId is None
        ):
            raise ValueError("A relationship or record is required")
        return self


class MessageInput(ProfileFields):
    clientMessageId: UUID
    body: Annotated[str, Field(min_length=1, max_length=4000)]


class ReadInput(ProfileFields):
    lastSeq: Annotated[int, Field(ge=0, strict=True)]


class MessageView(ProfileFields):
    id: UUID
    conversationId: UUID
    senderId: UUID
    clientMessageId: UUID
    authorRole: Literal["coach", "student"]
    seq: int
    body: str
    createdAt: datetime


class ConversationView(ProfileFields):
    id: UUID
    studentId: UUID
    relationshipId: UUID
    kind: Literal["private", "feedback"]
    workoutLogId: UUID | None
    mealLogId: UUID | None
    recordRemoved: bool
    recordLabel: str | None
    recordDay: date | None
    studentName: str
    coachName: str
    writable: bool
    unreadCount: int
    lastMessage: MessageView | None
    lastSeq: int


class ConversationPage(ProfileFields):
    items: list[ConversationView]
    nextCursor: str | None


class MessagePage(ProfileFields):
    conversation: ConversationView
    items: list[MessageView]
    nextAfterSeq: int
    hasMore: bool
