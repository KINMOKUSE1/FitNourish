from datetime import date, datetime
from typing import Annotated, Literal
from uuid import UUID, uuid4

from pydantic import Field, RootModel

from app.library.schemas import ExerciseView, FoodView
from app.profiles.schemas import ProfileFields, ProfileView
from app.schemas import ApiError


class SetTarget(ProfileFields):
    kg: (
        Annotated[
            float,
            Field(ge=0, le=1000, multiple_of=0.01, strict=True, allow_inf_nan=False),
        ]
        | None
    ) = None
    reps: Annotated[int, Field(ge=1, le=1000, strict=True)] | None = None
    seconds: Annotated[int, Field(ge=1, le=86400, strict=True)] | None = None
    restSeconds: Annotated[int, Field(ge=0, le=3600, strict=True)] = 60


class AssignedExercise(ProfileFields):
    id: UUID = Field(default_factory=uuid4)
    exerciseVersionId: UUID | None = None
    sets: list[SetTarget] = Field(default_factory=list, max_length=50)


class WorkoutDraft(ProfileFields):
    id: UUID = Field(default_factory=uuid4)
    day: date | None = None
    title: Annotated[str, Field(max_length=200)] = ""
    exercises: list[AssignedExercise] = Field(default_factory=list, max_length=30)


class TrainingContent(ProfileFields):
    sessions: list[WorkoutDraft] = Field(default_factory=list, max_length=120)


class NutritionTargets(ProfileFields):
    energyKcal: (
        Annotated[
            float,
            Field(
                ge=0, le=100000, multiple_of=0.0001, strict=True, allow_inf_nan=False
            ),
        ]
        | None
    ) = None
    proteinG: (
        Annotated[
            float,
            Field(ge=0, le=10000, multiple_of=0.0001, strict=True, allow_inf_nan=False),
        ]
        | None
    ) = None
    fatG: (
        Annotated[
            float,
            Field(ge=0, le=10000, multiple_of=0.0001, strict=True, allow_inf_nan=False),
        ]
        | None
    ) = None
    carbohydrateG: (
        Annotated[
            float,
            Field(ge=0, le=10000, multiple_of=0.0001, strict=True, allow_inf_nan=False),
        ]
        | None
    ) = None


class PlannedFood(ProfileFields):
    id: UUID = Field(default_factory=uuid4)
    foodVersionId: UUID | None = None
    grams: (
        Annotated[
            float,
            Field(
                ge=0.01, le=10000, multiple_of=0.01, strict=True, allow_inf_nan=False
            ),
        ]
        | None
    ) = None


class MealDraft(ProfileFields):
    id: UUID = Field(default_factory=uuid4)
    name: Annotated[str, Field(max_length=200)] = ""
    items: list[PlannedFood] = Field(default_factory=list, max_length=50)


class NutritionDayDraft(ProfileFields):
    id: UUID = Field(default_factory=uuid4)
    day: date | None = None
    targets: NutritionTargets = Field(default_factory=NutritionTargets)
    meals: list[MealDraft] = Field(default_factory=list, max_length=12)


class NutritionContent(ProfileFields):
    days: list[NutritionDayDraft] = Field(default_factory=list, max_length=91)


class DraftBase(ProfileFields):
    relationshipId: UUID
    name: Annotated[str, Field(min_length=1, max_length=200)]
    startsOn: date | None = None
    endsOn: date | None = None


class TrainingDraftCreate(DraftBase):
    kind: Literal["training"]
    content: TrainingContent = Field(default_factory=TrainingContent)


class NutritionDraftCreate(DraftBase):
    kind: Literal["nutrition"]
    content: NutritionContent = Field(default_factory=NutritionContent)


DraftCreate = Annotated[
    TrainingDraftCreate | NutritionDraftCreate, Field(discriminator="kind")
]


class TrainingDraftEdit(TrainingDraftCreate):
    revision: Annotated[int, Field(ge=1, strict=True)]


class NutritionDraftEdit(NutritionDraftCreate):
    revision: Annotated[int, Field(ge=1, strict=True)]


DraftEdit = Annotated[
    TrainingDraftEdit | NutritionDraftEdit, Field(discriminator="kind")
]


class ResourceWarning(ProfileFields):
    versionId: UUID
    code: Literal["DISABLED_RESOURCE", "RESOURCE_CHANGED", "RESOURCE_MISSING"]


class StageDraftOrigin(ProfileFields):
    reviewId: UUID
    adjustmentIndex: int
    instruction: str
    periodStart: date
    periodEnd: date
    mode: Literal["live", "sample"]
    model: str


class DraftMetadata(ProfileFields):
    id: UUID
    studentId: UUID
    createdAt: datetime
    resourceWarnings: list[ResourceWarning]
    publishedVersionId: UUID | None = None
    origin: StageDraftOrigin | None = None


class TrainingDraftView(TrainingDraftEdit, DraftMetadata):
    exerciseReferences: list[ExerciseView]


class NutritionDraftView(NutritionDraftEdit, DraftMetadata):
    foodReferences: list[FoodView]


class DraftView(
    RootModel[
        Annotated[TrainingDraftView | NutritionDraftView, Field(discriminator="kind")]
    ]
):
    pass


class DraftPage(ProfileFields):
    relationshipId: UUID
    items: list[DraftView]
    nextCursor: str | None


class TemplateContent(ProfileFields):
    exercises: list[AssignedExercise] = Field(default_factory=list, max_length=30)


class TemplateCreate(ProfileFields):
    name: Annotated[str, Field(min_length=1, max_length=200)]
    content: TemplateContent = Field(default_factory=TemplateContent)


class TemplateEdit(TemplateCreate):
    revision: Annotated[int, Field(ge=1, strict=True)]


class TemplateView(TemplateEdit):
    id: UUID
    createdAt: datetime
    resourceWarnings: list[ResourceWarning]
    exerciseReferences: list[ExerciseView]


class TemplatePage(ProfileFields):
    items: list[TemplateView]
    nextCursor: str | None


class TemplateCopy(ProfileFields):
    draftRevision: Annotated[int, Field(ge=1, strict=True)]
    templateId: UUID
    day: date


class NutritionCopy(ProfileFields):
    draftRevision: Annotated[int, Field(ge=1, strict=True)]
    sourceDay: date
    targetDay: date


class PreviewInput(ProfileFields):
    draftRevision: Annotated[int, Field(ge=1, strict=True)]
    effectiveFrom: date
    replaceVersionId: UUID | None = None
    riskAcknowledgement: Annotated[str, Field(min_length=1, max_length=1000)] | None = (
        None
    )


class PlanChange(ProfileFields):
    date: date
    action: Literal["add", "replace", "remove"]
    description: str


class NutrientValues(ProfileFields):
    energyKcal: float
    proteinG: float
    fatG: float
    carbohydrateG: float


class NutrientDelta(ProfileFields):
    energyKcal: float | None
    proteinG: float | None
    fatG: float | None
    carbohydrateG: float | None


class NutritionMealSummary(ProfileFields):
    id: UUID
    name: str
    planned: NutrientValues | None


class NutritionSummary(ProfileFields):
    day: date | None
    targets: NutritionTargets
    planned: NutrientValues | None
    difference: NutrientDelta
    meals: list[NutritionMealSummary]


class PreviewView(ProfileFields):
    previewId: UUID | None
    kind: Literal["training", "nutrition"]
    studentId: UUID
    effectiveFrom: date
    changes: list[PlanChange]
    conflicts: list[ApiError]
    profileSnapshot: ProfileView
    expiresAt: datetime | None
    nutritionSummary: list[NutritionSummary] = Field(default_factory=list)


class DeliverInput(ProfileFields):
    previewId: UUID
    draftRevision: Annotated[int, Field(ge=1, strict=True)]


class VersionCopy(ProfileFields):
    name: Annotated[str, Field(min_length=1, max_length=200)]
    startsOn: date


class WithdrawInput(ProfileFields):
    effectiveFrom: date
    expectedEffectiveFrom: date
    expectedEffectiveTo: date
    confirm: Literal[True]


class PrescribedSetView(SetTarget):
    id: UUID
    setNo: int


class PlannedExercise(ProfileFields):
    exerciseOrder: int
    exerciseId: UUID
    exerciseVersionId: UUID
    name: str
    measureKind: Literal["weighted_reps", "bodyweight_reps", "timed"]
    instructions: str
    sets: list[PrescribedSetView]


class WorkoutView(ProfileFields):
    id: UUID
    day: date
    ordinal: int
    title: str
    exercises: list[PlannedExercise]


class VersionBase(ProfileFields):
    id: UUID
    studentId: UUID
    relationshipId: UUID
    name: str
    start: date
    end: date
    publishedAt: datetime
    effectiveFrom: date | None = None
    effectiveTo: date | None = None
    profileSnapshot: ProfileView


class TrainingVersionView(VersionBase):
    kind: Literal["training"]
    contentSnapshot: TrainingContent
    workouts: list[WorkoutView]


class PlannedFoodView(ProfileFields):
    id: UUID
    foodId: UUID
    foodVersionId: UUID
    name: str
    state: Literal["raw", "cooked", "ready_to_eat"]
    source: str
    unit: Literal["per_100g"]
    per100g: NutrientValues
    grams: float
    planned: NutrientValues


class MealView(ProfileFields):
    id: UUID
    ordinal: int
    name: str
    items: list[PlannedFoodView]
    planned: NutrientValues


class NutritionDayView(ProfileFields):
    id: UUID
    day: date
    targets: NutrientValues
    meals: list[MealView]
    planned: NutrientValues


class NutritionVersionView(VersionBase):
    kind: Literal["nutrition"]
    contentSnapshot: NutritionContent
    days: list[NutritionDayView]


class VersionView(
    RootModel[
        Annotated[
            TrainingVersionView | NutritionVersionView, Field(discriminator="kind")
        ]
    ]
):
    pass


class CalendarWorkoutActual(ProfileFields):
    id: UUID
    slotId: UUID
    status: Literal["in_progress", "completed", "partial", "skipped"]
    savedSets: int
    plannedSets: int
    volumeKg: float


class TrainingCalendarDay(ProfileFields):
    kind: Literal["training"]
    day: date
    versionId: UUID
    workouts: list[WorkoutView]
    actual: list[CalendarWorkoutActual] | None = None


class NutritionCalendarActual(ProfileFields):
    total: NutrientValues
    recordedMeals: int
    missingMeals: int
    confirmed: bool


class NutritionCalendarDay(ProfileFields):
    kind: Literal["nutrition"]
    day: date
    versionId: UUID
    nutrition: NutritionDayView
    actual: NutritionCalendarActual | None = None


CalendarDay = Annotated[
    TrainingCalendarDay | NutritionCalendarDay, Field(discriminator="kind")
]


class CalendarView(ProfileFields):
    studentId: UUID
    items: list[CalendarDay]
    actualWorkouts: list["CalendarActualWorkout"] = Field(default_factory=list)
    actualNutrition: list["CalendarActualNutrition"] = Field(default_factory=list)


class CalendarActualWorkout(ProfileFields):
    id: UUID
    day: date
    title: str
    status: Literal["in_progress", "completed", "partial", "skipped"]
    savedSets: int
    volumeKg: float


class CalendarActualNutrition(ProfileFields):
    day: date
    total: NutrientValues


class VersionPage(ProfileFields):
    items: list[VersionView]
    nextCursor: str | None
