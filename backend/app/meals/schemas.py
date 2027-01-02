from datetime import date
from typing import Annotated, Literal
from uuid import UUID

from pydantic import Field

from app.plans.schemas import MealView, NutrientValues
from app.profiles.schemas import ProfileFields


class IntakeInput(ProfileFields):
    foodVersionId: UUID
    grams: Annotated[
        float,
        Field(ge=0.01, le=10000, multiple_of=0.01, strict=True, allow_inf_nan=False),
    ]


class MealInput(ProfileFields):
    revision: Annotated[int, Field(ge=0, strict=True)]
    mealSlotId: UUID | None
    eatenOn: date
    name: Annotated[str, Field(min_length=1, max_length=200)]
    status: Literal["recorded", "not_eaten"]
    items: list[IntakeInput] = Field(max_length=50)


class IntakeView(ProfileFields):
    id: UUID
    foodId: UUID
    foodVersionId: UUID
    name: str
    state: Literal["raw", "cooked", "ready_to_eat"]
    source: str
    unit: Literal["per_100g"]
    grams: float
    per100g: NutrientValues
    actual: NutrientValues


class MealRecordView(ProfileFields):
    canDiscuss: bool = False
    id: UUID
    mealSlotId: UUID | None
    eatenOn: date
    name: str
    status: Literal["recorded", "not_eaten"]
    revision: int
    items: list[IntakeView]
    actual: NutrientValues


class MealRecordingSlot(ProfileFields):
    slot: MealView
    recordId: UUID | None
    revision: int
    record: MealRecordView | None


class NutritionRecordingDay(ProfileFields):
    day: date
    targets: NutrientValues | None
    plannedMeals: list[MealRecordingSlot]
    additionalRecords: list[MealRecordView]
    actual: NutrientValues | None
    difference: NutrientValues | None
    missingMealIds: list[UUID]
    canConfirm: bool
    confirmed: bool = False
    basis: str


class ConfirmationInput(ProfileFields):
    basis: Annotated[str, Field(min_length=64, max_length=64)]


class MealRecordPage(ProfileFields):
    items: list[MealRecordView]
    nextCursor: str | None
