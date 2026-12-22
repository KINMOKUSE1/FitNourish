from fastapi import HTTPException

from app.ai.lifetime import expired, pending_problem
from app.ai.stages.inputs import stage_input
from app.ai.stages.models import StageReview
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
    if expired(row.created_at):
        raise HTTPException(409, "AI_PREVIEW_EXPIRED")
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
                conflict(
                    error.detail, "统计、目标或日期已更新，或预览已过期，请重新预览。"
                )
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
            "演示样例，非真实模型。仅示范依据核对和转草稿，不判断训练或饮食效果。"
        ),
        "findings": [
            {
                "basisKey": "samples",
                "text": "请核对下方有效样本数；无记录不能等同未执行。",
            },
            {
                "basisKey": "missing",
                "text": "先核实缺失日期、未确认营养及无阶段目标，不能推断为零。",
            },
        ],
        "adjustments": [
            {
                "kind": "training",
                "instruction": (
                    "先与学员核实缺失训练样本及当前条件，再安排新的训练草稿；"
                    "不得自动增加负荷。"
                ),
                "basisKeys": ["samples", "missing"],
            },
            {
                "kind": "nutrition",
                "instruction": (
                    "先核实缺失饮食及过敏信息，再起草营养安排；不得把漏记当作未进食。"
                ),
                "basisKeys": ["samples", "missing"],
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
    if not body.safetyConfirmed:
        raise HTTPException(422, "AI_REVIEW_REQUIRED")
    origin_key = {"reviewId": str(row.id), "adjustmentIndex": body.adjustmentIndex}
    existing = review_draft(db, row.author_id, origin_key)
    if existing is not None:
        return draft_view(existing, db)
    unchanged(db, row, relation)
    adjustments = row.proposal["adjustments"]
    if body.adjustmentIndex >= len(adjustments):
        raise HTTPException(422, "MALFORMED_REQUEST")
    if row.proposal["unresolvedIssues"]:
        raise HTTPException(409, "AI_CONTENT_CONFLICT")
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
    db.commit()
    return draft_view(draft, db)


def finish(db, token, identifier, result, problem):
    row, relation = access(db, token, identifier)
    if row.state != "pending":
        return view(db, row, relation)
    try:
        unchanged(db, row, relation)
    except HTTPException as error:
        problem = conflict(error.detail, "生成依据已有更新或预览过期，请重新预览。")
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
