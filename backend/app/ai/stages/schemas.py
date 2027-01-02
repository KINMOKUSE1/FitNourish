from datetime import date, datetime
from typing import Annotated, Literal
from uuid import UUID

from pydantic import Field

from app.profiles.schemas import ProfileFields
from app.progress.schemas import ProgressView, WindowDays
from app.schemas import ApiError

BasisKey = Literal["period", "samples", "missing", "goals", "training", "nutrition"]
ReviewText = Annotated[str, Field(min_length=1, max_length=2000)]


class StageFinding(ProfileFields):
    basisKey: BasisKey
    text: ReviewText


class StageAdjustment(ProfileFields):
    kind: Literal["training", "nutrition"]
    instruction: ReviewText
    basisKeys: list[BasisKey] = Field(min_length=1, max_length=6)


class StageProposal(ProfileFields):
    summary: ReviewText
    findings: list[StageFinding] = Field(min_length=1, max_length=12)
    adjustments: list[StageAdjustment] = Field(max_length=4)
    unresolvedIssues: list[ReviewText] = Field(max_length=20)


class StageDraftRequest(ProfileFields):
    adjustmentIndex: Annotated[int, Field(ge=0, le=3, strict=True)]
    safetyConfirmed: Annotated[bool, Field(strict=True)]


class StageInput(ProfileFields):
    relationshipId: UUID
    days: WindowDays


class StageGoal(ProfileFields):
    primaryGoal: str
    startsOn: date
    deadline: date | None
    baselineKg: float | None
    targetWeightKg: float | None
    endedAt: datetime | None


class StageSamples(ProfileFields):
    includesToday: bool
    trainingDaysWithValidSets: int
    nutritionDaysWithActual: int
    completeNutritionDays: int


class StageMissing(ProfileFields):
    trainingDaysWithoutValidSets: list[date]
    nutritionDaysWithoutActual: list[date]
    goalUnavailable: bool
    note: str


class StagePayload(ProfileFields):
    progress: ProgressView
    goals: list[StageGoal]
    samples: StageSamples
    missing: StageMissing


class StageReviewView(ProfileFields):
    id: UUID
    studentId: UUID
    relationshipId: UUID
    state: Literal["preview", "pending", "ready", "failed"]
    payload: StagePayload
    configured: bool
    mode: Literal["live", "sample"] | None
    dataConsent: Literal["fictional", "authorized"] | None
    proposal: StageProposal | None
    problem: ApiError | None
    model: str | None
    usage: dict | None
    createdAt: datetime
    conflicts: list[ApiError]
