from datetime import date, datetime
from typing import Annotated, Literal
from uuid import UUID

from pydantic import Field

from app.plans.schemas import NutritionContent, TrainingContent
from app.profiles.schemas import ProfileFields
from app.schemas import ApiError


class AIInput(ProfileFields):
    draftRevision: Annotated[int, Field(ge=1, strict=True)]
    resourceVersionIds: list[UUID] = Field(default_factory=list, max_length=100)
    instruction: Annotated[str, Field(min_length=1, max_length=2000)]
    riskReview: Annotated[str, Field(max_length=2000)] = ""
    replaceVersionId: UUID | None = None


class AIInputPreview(ProfileFields):
    previewId: UUID | None
    canGenerate: bool
    configured: bool
    conflicts: list[ApiError]
    payload: dict | None


class GenerateAI(ProfileFields):
    mode: Literal["live", "sample"]
    dataConsent: Literal["fictional", "authorized"]


class AIDecision(ProfileFields):
    decision: Literal["accept", "reject"]
    draftRevision: Annotated[int, Field(ge=1, strict=True)]
    safetyConfirmed: Annotated[bool, Field(strict=True)]


class ProposalBase(ProfileFields):
    startsOn: date
    endsOn: date
    summary: Annotated[str, Field(min_length=1, max_length=4000)]
    unresolvedIssues: list[Annotated[str, Field(min_length=1, max_length=1000)]] = (
        Field(max_length=30)
    )


class TrainingProposal(ProposalBase):
    kind: Literal["training"]
    content: TrainingContent


class NutritionProposal(ProposalBase):
    kind: Literal["nutrition"]
    content: NutritionContent


AIProposal = Annotated[
    TrainingProposal | NutritionProposal, Field(discriminator="kind")
]


class AIReviewView(ProfileFields):
    id: UUID
    draftId: UUID
    basedOnRevision: int
    currentDraftRevision: int
    state: Literal["preview", "pending", "ready", "failed", "accepted", "rejected"]
    mode: Literal["live", "sample"] | None
    dataConsent: Literal["fictional", "authorized"] | None
    proposal: AIProposal | None
    conflicts: list[ApiError]
    problem: ApiError | None
    model: str | None
    usage: dict | None
    payload: dict
    createdAt: datetime
