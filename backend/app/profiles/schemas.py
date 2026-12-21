from datetime import date, datetime
from typing import Annotated, Literal
from uuid import UUID
from zoneinfo import ZoneInfo

from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator

Step = Literal["basic", "goal", "training", "diet", "health"]
Answer = Literal["none", "known", "unknown"]
TextValue = Annotated[str, Field(min_length=1, max_length=1000)]
Weight = Annotated[float, Field(ge=0.01, le=500, strict=True, allow_inf_nan=False)]
Length = Annotated[float, Field(ge=0.01, le=300, strict=True, allow_inf_nan=False)]
Percent = Annotated[float, Field(ge=0, le=100, strict=True, allow_inf_nan=False)]


class ProfileFields(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)


class BasicFields(ProfileFields):
    displayName: Annotated[str, Field(min_length=1, max_length=100)] | None = None
    birthDate: date | None = None
    sex: Literal["female", "male", "other", "undisclosed"] | None = None
    heightCm: Length | None = None
    weightKg: Weight | None = None
    bodyFatPercent: Percent | None = None
    waistCm: Length | None = None
    hipCm: Length | None = None
    chestCm: Length | None = None

    @field_validator("birthDate")
    @classmethod
    def no_future_birth(cls, value):
        if value is not None and value > datetime.now(ZoneInfo("Asia/Shanghai")).date():
            raise ValueError("Birth date cannot be in the future")
        return value


class GoalFields(ProfileFields):
    primaryGoal: Annotated[str, Field(min_length=1, max_length=200)] | None = None
    targetWeightKg: Weight | None = None
    deadline: date | None = None
    otherGoals: TextValue | None = None


class TrainingFields(ProfileFields):
    experience: Literal["beginner", "intermediate", "advanced"] | None = None
    daysPerWeek: Annotated[int, Field(ge=1, le=7, strict=True)] | None = None
    sessionMinutes: Annotated[int, Field(ge=1, le=600, strict=True)] | None = None
    location: TextValue | None = None
    activityLevel: Literal["sedentary", "light", "moderate", "high"] | None = None
    availableDays: (
        Annotated[
            list[Literal["mon", "tue", "wed", "thu", "fri", "sat", "sun"]],
            Field(max_length=7),
        ]
        | None
    ) = None
    equipment: TextValue | None = None
    preferences: TextValue | None = None

    @field_validator("availableDays")
    @classmethod
    def unique_days(cls, value):
        if value is not None and len(value) != len(set(value)):
            raise ValueError("Days must be unique")
        return value


class DietFields(ProfileFields):
    dietType: TextValue | None = None
    mealsPerDay: Annotated[int, Field(ge=1, le=12, strict=True)] | None = None
    allergies: Answer | None = None
    allergyDetails: TextValue | None = None
    restrictions: TextValue | None = None
    preferences: TextValue | None = None
    cooking: TextValue | None = None
    budget: TextValue | None = None


class HealthFields(ProfileFields):
    status: Answer | None = None
    details: TextValue | None = None
    precautions: TextValue | None = None


class ProfilePatch(ProfileFields):
    revision: Annotated[int, Field(ge=0, strict=True)]
    resumeStep: Step | None = None
    basic: BasicFields | None = None
    goal: GoalFields | None = None
    training: TrainingFields | None = None
    diet: DietFields | None = None
    health: HealthFields | None = None

    @model_validator(mode="after")
    def nonempty_groups(self):
        changed = False
        for name in ("basic", "goal", "training", "diet", "health"):
            if name not in self.model_fields_set:
                continue
            group = getattr(self, name)
            if group is None:
                raise ValueError("A supplied group must be an object")
            changed = changed or bool(group.model_fields_set)
        if not changed and self.resumeStep is None:
            raise ValueError("Supply profile fields or a resume step")
        return self


class MeasurementView(BaseModel):
    id: UUID
    value: float
    measuredAt: datetime


class MissingField(BaseModel):
    path: str
    label: str
    step: Step


class Preparation(BaseModel):
    ready: bool
    missingFields: list[MissingField]


class FieldCount(BaseModel):
    completed: int
    required: int
    percent: float


class Completion(FieldCount):
    byStep: dict[Step, FieldCount]


class ProfileView(BaseModel):
    studentId: UUID
    currentGoalId: UUID | None = None
    relationshipId: UUID | None = None
    revision: int
    resumeStep: Step
    basic: BasicFields
    goal: GoalFields
    training: TrainingFields
    diet: DietFields
    health: HealthFields
    latestMeasurements: dict[str, MeasurementView]
    completion: Completion
    readiness: dict[Literal["training", "nutrition"], Preparation]
    warnings: list[str]


class NotePatch(ProfileFields):
    revision: Annotated[int, Field(ge=0, strict=True)]
    body: Annotated[str, Field(max_length=8000)]


class NoteView(BaseModel):
    relationshipId: UUID
    revision: int
    body: str


class SuggestionCreate(ProfileFields):
    body: Annotated[str, Field(min_length=1, max_length=2000)]
    step: Step | None = None
    expectedRelationshipId: UUID | None = None


class SuggestionView(BaseModel):
    id: UUID
    relationshipId: UUID
    body: str
    step: Step | None
    createdAt: datetime
    coachDisplayName: str
    relationshipEnded: bool


class SuggestionPage(BaseModel):
    items: list[SuggestionView]
    nextCursor: str | None
