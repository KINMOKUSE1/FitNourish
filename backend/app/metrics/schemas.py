from datetime import UTC, date, datetime
from typing import Annotated, Literal
from uuid import UUID
from zoneinfo import ZoneInfo

from pydantic import AwareDatetime, Field, field_validator, model_validator

from app.profiles.schemas import ProfileFields, TextValue, Weight

Metric = Literal["weight_kg", "body_fat_percent", "waist_cm", "hip_cm", "chest_cm"]


class MeasurementCreate(ProfileFields):
    metric: Metric
    value: Annotated[float, Field(ge=0, le=500, strict=True, allow_inf_nan=False)]
    measuredAt: AwareDatetime

    @field_validator("measuredAt")
    @classmethod
    def not_future(cls, value):
        if value > datetime.now(UTC):
            raise ValueError("Measurements cannot be in the future")
        return value

    @model_validator(mode="after")
    def metric_range(self):
        if self.metric == "body_fat_percent" and self.value > 100:
            raise ValueError("Percentage exceeds 100")
        if self.metric != "body_fat_percent" and self.value < 0.01:
            raise ValueError("A positive value is required")
        if self.metric not in ("weight_kg", "body_fat_percent") and self.value > 300:
            raise ValueError("Circumference exceeds 300 cm")
        return self


class MeasurementRecord(MeasurementCreate):
    id: UUID
    revision: int


class MeasurementEdit(MeasurementCreate):
    revision: Annotated[int, Field(ge=1, strict=True)]


class MeasurementPage(ProfileFields):
    items: list[MeasurementRecord]
    nextCursor: str | None


class GoalCreate(ProfileFields):
    primaryGoal: Annotated[str, Field(min_length=1, max_length=200)]
    targetWeightKg: Weight | None = None
    startsOn: date
    deadline: date | None = None
    otherGoals: TextValue | None = None
    expectedCurrentId: UUID | None

    @model_validator(mode="after")
    def valid_dates(self):
        if self.startsOn > datetime.now(ZoneInfo("Asia/Shanghai")).date():
            raise ValueError("Stage cannot start in the future")
        if self.deadline is not None and self.deadline < self.startsOn:
            raise ValueError("Deadline precedes stage start")
        return self


class GoalView(ProfileFields):
    id: UUID
    primaryGoal: str
    baselineKg: float | None
    targetWeightKg: float | None
    startsOn: date
    deadline: date | None
    otherGoals: str | None
    endedAt: datetime | None
    createdAt: datetime


class GoalProgress(ProfileFields):
    mode: Literal[
        "no_stage", "no_target", "no_baseline", "no_latest", "maintain", "progress"
    ]
    baselineKg: float | None
    latestKg: float | None
    targetKg: float | None
    progressPercent: float | None
    actualChangeKg: float | None
    daysRemaining: int | None


class GoalPage(ProfileFields):
    items: list[GoalView]
    current: GoalView | None
    summary: GoalProgress
    nextCursor: str | None
