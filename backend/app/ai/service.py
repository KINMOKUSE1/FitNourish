from datetime import date

from fastapi import HTTPException

from app.ai.inputs import build_input
from app.ai.lifetime import expired, pending_problem
from app.ai.models import AIReview
from app.ai.proposals import inspect, sample
from app.ai.schemas import AIInput
from app.config import Settings
from app.idempotency import Intent
from app.plans.service import access as draft_access
from app.plans.service import require_editable
from app.plans.validation import conflict
from app.student_access import require_role


def access(db, token, identifier):
    coach = require_role(db, token, "coach", lock=False)
    row = db.get(AIReview, identifier)
    if row is None or row.author_id != coach.id:
        raise HTTPException(404, "RESOURCE_NOT_FOUND")
    draft = draft_access(db, token, row.draft_id)
    db.refresh(row)
    return row, draft


def unchanged(db, row, draft):
    if expired(row.created_at):
        raise HTTPException(409, "AI_PREVIEW_EXPIRED")
    if draft.revision != row.draft_revision:
        raise HTTPException(409, "AI_INPUT_CHANGED")
    current, conflicts = build_input(db, draft, AIInput.model_validate(row.request))
    if conflicts or current != row.payload:
        raise HTTPException(409, "AI_INPUT_CHANGED")


def view(db, row, draft):
    interrupted = pending_problem(row.state, row.created_at)
    conflicts = []
    if row.proposal is not None and row.state == "ready":
        try:
            unchanged(db, row, draft)
            conflicts = inspect(
                db, draft, row.proposal, AIInput.model_validate(row.request)
            )
        except HTTPException as error:
            expired = error.detail == "AI_PREVIEW_EXPIRED"
            conflicts.append(
                conflict(
                    "AI_PREVIEW_EXPIRED" if expired else "AI_INPUT_CHANGED",
                    "这次预览已过期，请重新预览。"
                    if expired
                    else "资料、资源或草稿已有更新，请重新预览，不能直接采纳旧建议。",
                )
            )
    return {
        "id": row.id,
        "draftId": draft.id,
        "basedOnRevision": row.draft_revision,
        "currentDraftRevision": draft.revision,
        "state": "failed" if interrupted else row.state,
        "mode": row.mode,
        "dataConsent": row.data_consent,
        "proposal": row.proposal,
        "conflicts": conflicts,
        "problem": interrupted or row.problem,
        "model": row.model,
        "usage": row.usage,
        "payload": row.payload,
        "createdAt": row.created_at,
    }


def begin_generation(db, token, identifier, body, key):
    row, draft = access(db, token, identifier)
    intent = Intent.from_payload(
        row.author_id,
        "generateAI",
        key,
        {"previewId": str(identifier), **body.model_dump()},
    )
    if intent.recall(db) is not None:
        return {"result": view(db, row, draft)}
    require_editable(db, draft)
    unchanged(db, row, draft)
    if row.state != "preview":
        raise HTTPException(409, "AI_ALREADY_GENERATED")
    settings = Settings()
    if body.mode == "live" and (
        not settings.deepseek_api_key
        or not settings.deepseek_api_key.get_secret_value()
    ):
        raise HTTPException(503, "AI_NOT_CONFIGURED")
    row.mode, row.data_consent = body.mode, body.dataConsent
    intent.record(db, row.id)
    if body.mode == "sample":
        row.proposal = sample(row.payload)
        row.state, row.model = "ready", "prebuilt-sample"
        db.commit()
        return {"result": view(db, row, draft)}
    payload = row.payload
    row.state = "pending"
    db.commit()
    return {"payload": payload}


def finish_generation(db, token, identifier, result, problem):
    row, draft = access(db, token, identifier)
    if row.state != "pending":
        return view(db, row, draft)
    try:
        unchanged(db, row, draft)
    except HTTPException as error:
        problem = conflict(
            error.detail, "生成依据已有更新或预览过期，原草稿未改变，请重新预览。"
        )
    if problem is not None:
        row.state, row.problem = "failed", problem
    else:
        row.proposal, row.model, row.usage = (
            result["proposal"],
            result["model"],
            result["usage"],
        )
        row.state = "ready"
    db.commit()
    return view(db, row, draft)


def decide(db, token, identifier, body):
    row, draft = access(db, token, identifier)
    target_state = "accepted" if body.decision == "accept" else "rejected"
    if row.state == target_state:
        return view(db, row, draft)
    if row.state != "ready":
        raise HTTPException(409, "AI_RESULT_NOT_READY")
    if body.decision == "accept":
        require_editable(db, draft)
        if (
            body.draftRevision != row.draft_revision
            or draft.revision != row.draft_revision
        ):
            raise HTTPException(409, "REVISION_CONFLICT")
        if not body.safetyConfirmed:
            raise HTTPException(422, "AI_REVIEW_REQUIRED")
        unchanged(db, row, draft)
        if inspect(db, draft, row.proposal, AIInput.model_validate(row.request)):
            raise HTTPException(409, "AI_CONTENT_CONFLICT")
        proposal = row.proposal
        draft.content = proposal["content"]
        draft.starts_on, draft.ends_on = (
            date.fromisoformat(proposal["startsOn"]),
            date.fromisoformat(proposal["endsOn"]),
        )
        draft.revision += 1
    row.state = target_state
    db.commit()
    return view(db, row, draft)
