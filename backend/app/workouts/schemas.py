from datetime import date, datetime
from typing import Annotated, Literal
from uuid import UUID

from pydantic import Field

from app.plans.schemas import PrescribedSetView
from app.profiles.schemas import ProfileFields


class ExerciseStart(ProfileFields):
    exerciseVersionId: UUID
    setCount: Annotated[int, Field(ge=1, le=50, strict=True)]


class PlannedWorkoutCreate(ProfileFields):
    slotId: UUID
    performedOn: date


class AutonomousWorkoutCreate(ProfileFields):
    slotId: None = None
    performedOn: date
    title: Annotated[str, Field(min_length=1, max_length=200)] = "自主训练"
    exercises: list[ExerciseStart] = Field(min_length=1, max_length=30)


WorkoutCreate = PlannedWorkoutCreate | AutonomousWorkoutCreate


class ActualBase(ProfileFields):
    revision: Annotated[int, Field(ge=1, strict=True)]
    exerciseVersionId: UUID


class WeightedActual(ActualBase):
    mode: Literal["weighted"]
    kg: Annotated[
        float, Field(ge=0, le=1000, multiple_of=0.01, strict=True, allow_inf_nan=False)
    ]
    reps: Annotated[int, Field(ge=1, le=1000, strict=True)]


class BodyweightActual(ActualBase):
    mode: Literal["bodyweight"]
    reps: Annotated[int, Field(ge=1, le=1000, strict=True)]


class TimedActual(ActualBase):
    mode: Literal["timed"]
    seconds: Annotated[int, Field(ge=1, le=86400, strict=True)]


ActualInput = Annotated[
    WeightedActual | BodyweightActual | TimedActual, Field(discriminator="mode")
]


class ActualSet(ProfileFields):
    setNo: int
    kg: float | None
    reps: int | None
    seconds: int | None


class PreviousPerformance(ProfileFields):
    performedOn: date
    sets: list[ActualSet]


class ExecutedExercise(ProfileFields):
    exerciseOrder: int
    exerciseVersionId: UUID
    exerciseId: UUID
    name: str
    measureKind: Literal["weighted_reps", "bodyweight_reps", "timed"]
    expectedSets: int | None
    targetSets: list[PrescribedSetView] | None
    sets: list[ActualSet]
    previous: PreviousPerformance | None = None


class WorkoutSummary(ProfileFields):
    savedSets: int
    plannedSets: int | None
    volumeKg: float
    totalReps: int
    totalSeconds: int


class WorkoutRecordView(ProfileFields):
    id: UUID
    slotId: UUID | None
    performedOn: date
    title: str
    status: Literal["in_progress", "completed", "partial", "skipped"]
    revision: int
    notes: str
    startedAt: datetime
    endedAt: datetime | None
    isBackfill: bool
    exercises: list[ExecutedExercise]
    summary: WorkoutSummary
    canDiscuss: bool = False


class WorkoutPage(ProfileFields):
    items: list[WorkoutRecordView]
    nextCursor: str | None


class StatusInput(ProfileFields):
    revision: Annotated[int, Field(ge=1, strict=True)]
    status: Literal["in_progress", "completed", "partial", "skipped"]
    notes: Annotated[str, Field(max_length=1000)] | None = None
    performedOn: date | None = None
