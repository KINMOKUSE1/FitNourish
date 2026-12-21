from datetime import date, datetime
from typing import Literal
from uuid import UUID

from app.profiles.schemas import ProfileFields

Angle = Literal["front", "side", "back"]


class PhotoView(ProfileFields):
    id: UUID
    takenOn: date
    angle: Angle
    width: int
    height: int
    createdAt: datetime
    sharedWithCurrentCoach: bool


class PhotoPage(ProfileFields):
    currentRelationshipId: UUID | None
    items: list[PhotoView]
    nextCursor: str | None
