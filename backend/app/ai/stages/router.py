from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Security
from starlette.concurrency import run_in_threadpool

from app.ai.provider import ProviderFailure
from app.ai.schemas import GenerateAI
from app.ai.stages import provider, service
from app.ai.stages.inputs import stage_input
from app.ai.stages.models import StageReview
from app.ai.stages.schemas import StageDraftRequest, StageInput, StageReviewView
from app.auth import DB, WRITE, error_responses, session_cookie
from app.idempotency import RequiredKey
from app.plans.schemas import DraftView
from app.student_access import coached_student

router = APIRouter(
    prefix="/api/v1", responses=error_responses(401, 403, 404, 409, 422, 503)
)
Token = Annotated[str | None, Security(session_cookie)]


@router.post(
    "/students/{studentId}/stage-previews",
    response_model=StageReviewView,
    operation_id="previewStageInput",
    dependencies=WRITE,
)
def preview(studentId: UUID, body: StageInput, db: DB, token: Token = None):
    relation = coached_student(db, token, studentId, body.relationshipId)
    row = StageReview(
        student_id=studentId,
        relationship_id=relation.id,
        author_id=relation.coach_id,
        days=body.days,
        payload=stage_input(db, studentId, body.days, relation),
    )
    db.add(row)
    db.commit()
    return service.view(db, row, relation)


@router.post(
    "/stage-reviews/{reviewId}/generate",
    response_model=StageReviewView,
    operation_id="generateStageReview",
    dependencies=WRITE,
)
async def generate(
    reviewId: UUID, body: GenerateAI, db: DB, key: RequiredKey, token: Token = None
):
    prepared = await run_in_threadpool(service.begin, db, token, reviewId, body, key)
    if "result" in prepared:
        return prepared["result"]
    result = problem = None
    try:
        result = await provider.generate(prepared["payload"])
    except ProviderFailure as failure:
        problem = failure.problem
    return await run_in_threadpool(service.finish, db, token, reviewId, result, problem)


@router.get(
    "/stage-reviews/{reviewId}",
    response_model=StageReviewView,
    operation_id="getStageReview",
)
def get_review(reviewId: UUID, db: DB, token: Token = None):
    row, relation = service.access(db, token, reviewId)
    return service.view(db, row, relation)


@router.post(
    "/stage-reviews/{reviewId}/drafts",
    response_model=DraftView,
    status_code=201,
    operation_id="createStageAdjustmentDraft",
    dependencies=WRITE,
)
def draft(reviewId: UUID, body: StageDraftRequest, db: DB, token: Token = None):
    return service.create_draft(db, token, reviewId, body)
