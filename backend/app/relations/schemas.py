from datetime import datetime
from typing import Annotated, Literal
from uuid import UUID

from pydantic import (
    AwareDatetime,
    BaseModel,
    ConfigDict,
    Field,
    StringConstraints,
    field_validator,
)


class Input(BaseModel):
    model_config = ConfigDict(extra="forbid")


class CoachProfileData(Input):
    displayName: Annotated[
        str, StringConstraints(strip_whitespace=True, min_length=1, max_length=100)
    ]
    introduction: Annotated[str, Field(max_length=5000)]


class InviteCreate(Input):
    expiresAt: AwareDatetime


class InviteStatus(BaseModel):
    id: UUID
    expiresAt: datetime
    revokedAt: datetime | None
    consumedAt: datetime | None


class Invite(InviteStatus):
    code: str


class InviteCode(Input):
    code: Annotated[
        str, Field(min_length=1, max_length=256, json_schema_extra={"writeOnly": True})
    ]


class InviteAccept(InviteCode):
    expectedRelationshipId: UUID | None


class InvitePreview(BaseModel):
    coachId: UUID
    displayName: str
    introduction: str
    sharingNotice: str
    currentRelationshipId: UUID | None
    currentCoachDisplayName: str | None
    changeNotice: str


class RelationshipData(BaseModel):
    id: UUID
    coachId: UUID
    studentId: UUID
    startedAt: datetime
    endedAt: datetime | None
    endedBy: UUID | None
    coachDisplayName: str
    studentDisplayName: str | None = None


class ConfirmEnd(Input):
    confirm: Literal[True]

    @field_validator("confirm", mode="before")
    @classmethod
    def explicit_confirmation(cls, value):
        if value is not True:
            raise ValueError("Explicit confirmation required")
        return value


class CoachProfileView(BaseModel):
    displayName: str
    introduction: str


class NotificationData(BaseModel):
    id: UUID
    relationshipId: UUID
    kind: Literal["relationship_started", "relationship_ended", "profile_suggestion"]
    createdAt: datetime
    readAt: datetime | None


class InvitePage(BaseModel):
    items: list[InviteStatus]
    nextCursor: str | None


class RelationshipPage(BaseModel):
    items: list[RelationshipData]
    nextCursor: str | None


class NotificationPage(BaseModel):
    items: list[NotificationData]
    nextCursor: str | None
