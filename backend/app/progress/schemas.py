from datetime import date
from enum import IntEnum
from typing import Literal

from app.plans.schemas import NutrientValues
from app.profiles.schemas import ProfileFields


class WindowDays(IntEnum):
    week = 7
    month = 30


class TrainingPlanStats(ProfileFields):
    scheduled: int
    completed: int
    partial: int
    skipped: int
    missed: int
    unfinished: int
    completionRate: float | None
    streak: int


class TrainingActualStats(ProfileFields):
    workoutCount: int
    activeDays: int
    savedSets: int
    volumeKg: float
    weightedReps: int
    bodyweightReps: int
    timedSeconds: int


class TrainingSlice(ProfileFields):
    plan: TrainingPlanStats
    actual: TrainingActualStats


class TrainingDay(TrainingSlice):
    day: date


class TrainingProgress(ProfileFields):
    ended: TrainingSlice
    today: TrainingSlice
    daily: list[TrainingDay]


class ProgressPeriod(ProfileFields):
    days: int
    start: date
    end: date
    endedThrough: date


class NutrientAssessment(ProfileFields):
    target: float | None
    actual: float | None
    difference: float | None
    ratioPercent: float | None
    inRange: bool | None


class NutritionDayStats(ProfileFields):
    day: date
    hasPlan: bool
    completeness: Literal["no_plan", "missing", "partial", "unconfirmed", "complete"]
    missingMeals: int
    targets: NutrientValues | None
    actual: NutrientValues | None
    nutrients: dict[str, NutrientAssessment]


class RecordCompletenessStats(ProfileFields):
    completeDays: int
    scheduledDays: int
    rate: float | None
    missingDays: int
    partialDays: int
    unconfirmedDays: int


class NutrientRate(ProfileFields):
    inRangeDays: int
    eligibleDays: int
    rate: float | None
    zeroTargetDays: int


class NutritionPeriodStats(ProfileFields):
    recordCompleteness: RecordCompletenessStats
    nutrients: dict[str, NutrientRate]


class NutritionProgress(ProfileFields):
    ended: NutritionPeriodStats
    today: NutritionDayStats
    daily: list[NutritionDayStats]


class ProgressView(ProfileFields):
    period: ProgressPeriod
    training: TrainingProgress
    nutrition: NutritionProgress
