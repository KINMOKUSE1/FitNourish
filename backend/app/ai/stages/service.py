from datetime import date, timedelta

from fastapi import HTTPException

from app.ai.lifetime import pending_problem
from app.ai.stages.inputs import stage_input
from app.ai.stages.models import StageReview
from app.business_time import today
from app.config import Settings
from app.idempotency import Intent
from app.plans.service import new_review_draft, review_draft
from app.plans.service import view as draft_view
from app.plans.validation import conflict
from app.student_access import coached_student, require_role


def access(db, token, identifier):
    actor = require_role(db, token, "coach", lock=False)
    row = db.get(StageReview, identifier)
    if row is None or row.author_id != actor.id:
        raise HTTPException(404, "RESOURCE_NOT_FOUND")
    relation = coached_student(db, token, row.student_id, row.relationship_id)
    db.refresh(row)
    return row, relation


def unchanged(db, row, relation):
    if stage_input(db, row.student_id, row.days, relation) != row.payload:
        raise HTTPException(409, "AI_INPUT_CHANGED")


def view(db, row, relation):
    interrupted = pending_problem(row.state, row.created_at)
    conflicts = []
    if row.state == "ready":
        try:
            unchanged(db, row, relation)
        except HTTPException as error:
            conflicts.append(
                conflict(error.detail, "记录或目标已更新，重新生成复盘即可。")
            )
    return {
        "id": row.id,
        "studentId": row.student_id,
        "relationshipId": row.relationship_id,
        "state": "failed" if interrupted else row.state,
        "payload": row.payload,
        "configured": bool(Settings().deepseek_api_key),
        "mode": row.mode,
        "dataConsent": row.data_consent,
        "proposal": row.proposal,
        "problem": interrupted or row.problem,
        "model": row.model,
        "usage": row.usage,
        "createdAt": row.created_at,
        "conflicts": conflicts,
    }


def sample():
    return {
        "summary": (
            "下一阶段以稳定训练节奏和持续记录饮食为重点，沿用当前安排，逐步建立连续记"
            "录。"
        ),
        "findings": [
            {
                "basisKey": "training",
                "text": "结合已完成的训练安排下一周，优先保持规律执行。",
            },
            {
                "basisKey": "nutrition",
                "text": "沿用已有饮食安排，每餐结束后记录实际份量。",
            },
        ],
        "adjustments": [
            {
                "kind": "training",
                "instruction": (
                    "沿用当前训练动作和组次，在下一周均匀安排训练日，优先保持每周训练节奏。"
                ),
                "basisKeys": ["training"],
            },
            {
                "kind": "nutrition",
                "instruction": (
                    "沿用当前营养目标和常用食物，按早餐、午餐、晚餐编排，便于记录实际摄入。"
                ),
                "basisKeys": ["nutrition"],
            },
        ],
        "unresolvedIssues": [],
    }


def begin(db, token, identifier, body, key):
    row, relation = access(db, token, identifier)
    intent = Intent.from_payload(
        row.author_id,
        "generateStageReview",
        key,
        {"reviewId": str(identifier), **body.model_dump()},
    )
    if intent.recall(db) is not None:
        return {"result": view(db, row, relation)}
    unchanged(db, row, relation)
    if row.state != "preview":
        raise HTTPException(409, "AI_ALREADY_GENERATED")
    settings = Settings()
    if body.mode == "live" and not settings.deepseek_api_key:
        raise HTTPException(503, "AI_NOT_CONFIGURED")
    row.mode, row.data_consent = body.mode, body.dataConsent
    intent.record(db, row.id)
    if body.mode == "sample":
        row.proposal = sample()
        row.state, row.model = "ready", "prebuilt-sample"
        db.commit()
        return {"result": view(db, row, relation)}
    row.state = "pending"
    payload = row.payload
    db.commit()
    return {"payload": payload}


def create_draft(db, token, identifier, body):
    row, relation = access(db, token, identifier)
    if row.state != "ready":
        raise HTTPException(409, "AI_RESULT_NOT_READY")
    origin_key = {"reviewId": str(row.id), "adjustmentIndex": body.adjustmentIndex}
    existing = review_draft(db, row.author_id, origin_key)
    if existing is not None:
        return draft_view(existing, db)
    unchanged(db, row, relation)
    adjustments = row.proposal["adjustments"]
    if body.adjustmentIndex >= len(adjustments):
        raise HTTPException(422, "MALFORMED_REQUEST")
    suggestion = adjustments[body.adjustmentIndex]
    period = row.payload["progress"]["period"]
    draft = new_review_draft(
        db,
        relation,
        suggestion["kind"],
        {
            **origin_key,
            "instruction": suggestion["instruction"],
            "periodStart": period["start"],
            "periodEnd": period["end"],
            "mode": row.mode,
            "model": row.model,
        },
    )
    draft.name = "训练调整计划" if suggestion["kind"] == "training" else "营养调整计划"
    starts_on = max(today(), date.fromisoformat(period["end"]) + timedelta(days=1))
    draft.starts_on = starts_on
    draft.ends_on = starts_on + timedelta(days=6)
    db.commit()
    return draft_view(draft, db)


def finish(db, token, identifier, result, problem):
    row, relation = access(db, token, identifier)
    if row.state != "pending":
        return view(db, row, relation)
    try:
        unchanged(db, row, relation)
    except HTTPException as error:
        problem = conflict(error.detail, "记录或目标已更新，请重新生成复盘。")
    problem = pending_problem(row.state, row.created_at) or problem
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
    return view(db, row, relation)
