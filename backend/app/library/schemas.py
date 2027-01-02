from datetime import datetime
from typing import Annotated, Literal
from uuid import UUID

from pydantic import Field

from app.profiles.schemas import ProfileFields

Name = Annotated[str, Field(min_length=1, max_length=200)]
Revision = Annotated[int, Field(ge=1, strict=True)]


class ExerciseFields(ProfileFields):
    name: Name
    bodyPart: Name
    equipment: Name
    measureKind: Literal["weighted_reps", "bodyweight_reps", "timed"]
    instructions: Annotated[str, Field(min_length=1, max_length=4000)]
    isDemo: bool = False


class ExerciseEdit(ExerciseFields):
    revision: Revision
    enabled: bool


class VersionMetadata(ProfileFields):
    id: UUID
    versionId: UUID
    revision: Revision
    enabled: bool
    createdAt: datetime


class ExerciseView(ExerciseFields, VersionMetadata):
    pass


class ExercisePage(ProfileFields):
    items: list[ExerciseView]
    nextCursor: str | None


Nutrient = Annotated[float, Field(ge=0, le=100, strict=True, allow_inf_nan=False)]


class FoodFields(ProfileFields):
    name: Name
    category: Name
    state: Literal["raw", "cooked", "ready_to_eat"]
    unit: Literal["per_100g"]
    energyKcal: Annotated[float, Field(ge=0, le=1000, strict=True, allow_inf_nan=False)]
    proteinG: Nutrient
    fatG: Nutrient
    carbohydrateG: Nutrient
    source: Annotated[str, Field(min_length=1, max_length=1000)]
    isDemo: bool = False


class FoodEdit(FoodFields):
    revision: Revision
    enabled: bool


class FoodView(FoodFields, VersionMetadata):
    pass


class FoodPage(ProfileFields):
    items: list[FoodView]
    nextCursor: str | None
