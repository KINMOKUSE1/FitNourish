from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Header, Security
from starlette.concurrency import run_in_threadpool

from app.ai import provider, service
from app.ai.inputs import build_input
from app.ai.models import AIReview
from app.ai.schemas import AIDecision, AIInput, AIInputPreview, AIReviewView, GenerateAI
from app.auth import DB, WRITE, error_responses, session_cookie
from app.config import Settings
from app.plans.service import access, require_editable

router = APIRouter(
    prefix="/api/v1", responses=error_responses(401, 403, 404, 409, 422, 503)
)
Token = Annotated[str | None, Security(session_cookie)]
Key = Annotated[str, Header(alias="Idempotency-Key", min_length=1, max_length=200)]


@router.post(
    "/drafts/{draftId}/ai-previews",
    response_model=AIInputPreview,
    operation_id="previewAIInput",
    dependencies=WRITE,
)
def preview_input(draftId: UUID, body: AIInput, db: DB, token: Token = None):
    draft = access(db, token, draftId)
    require_editable(db, draft)
    payload, conflicts = build_input(db, draft, body)
    preview_id = None
    if payload is not None:
        review = AIReview(
            draft_id=draft.id,
            author_id=draft.author_id,
            draft_revision=draft.revision,
            request=body.model_dump(mode="json"),
            payload=payload,
        )
        db.add(review)
        db.commit()
        preview_id = review.id
    return {
        "previewId": preview_id,
        "canGenerate": payload is not None,
        "configured": bool(Settings().deepseek_api_key),
        "conflicts": conflicts,
        "payload": payload,
    }


@router.post(
    "/ai-previews/{previewId}/generate",
    response_model=AIReviewView,
    operation_id="generateAI",
    dependencies=WRITE,
)
async def generate(
    previewId: UUID, body: GenerateAI, db: DB, key: Key, token: Token = None
):
    prepared = await run_in_threadpool(
        service.begin_generation, db, token, previewId, body, key
    )
    if "result" in prepared:
        return prepared["result"]
    result = problem = None
    try:
        result = await provider.generate(prepared["payload"])
    except provider.ProviderFailure as failure:
        problem = failure.problem
    return await run_in_threadpool(
        service.finish_generation, db, token, previewId, result, problem
    )


@router.get(
    "/ai-reviews/{reviewId}", response_model=AIReviewView, operation_id="getAIReview"
)
def get_review(reviewId: UUID, db: DB, token: Token = None):
    row, draft = service.access(db, token, reviewId)
    return service.view(db, row, draft)


@router.post(
    "/ai-reviews/{reviewId}/decision",
    response_model=AIReviewView,
    operation_id="decideAIReview",
    dependencies=WRITE,
)
def decide(reviewId: UUID, body: AIDecision, db: DB, token: Token = None):
    return service.decide(db, token, reviewId, body)
