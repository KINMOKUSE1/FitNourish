import json
from datetime import UTC, datetime, timedelta
from typing import Annotated
from uuid import UUID
from zoneinfo import ZoneInfo

from fastapi import APIRouter, HTTPException, Security
from sqlalchemy import select

from app.auth import DB, WRITE, digest, error_responses, session_cookie
from app.plans import nutrition, training
from app.plans.delivery_models import PlanVersion, PlanWindow, WorkoutSlot
from app.plans.models import DeliveryPreview
from app.plans.nutrition_models import NutritionDay
from app.plans.occupancy import category_started
from app.plans.schemas import PreviewInput, PreviewView
from app.plans.service import access
from app.plans.validation import conflict
from app.profiles.service import profile_view

router = APIRouter(prefix="/api/v1", responses=error_responses(401, 403, 404, 409, 422))
Token = Annotated[str | None, Security(session_cookie)]


def preview_state(
    db, draft, effective_from, risk_acknowledgement, replace_version_id=None
):
    profile = profile_view(db, draft.student_id).model_dump(mode="json")
    conflicts = []
    readiness = profile["readiness"][draft.kind]
    if not readiness["ready"]:
        conflicts.append(
            conflict(
                "PROFILE_INCOMPLETE",
                "学员资料尚未齐全，请先补充所列字段。",
                {f["path"]: [f["label"]] for f in readiness["missingFields"]},
            )
        )
    if profile["health"].get("status") == "unknown":
        conflicts.append(
            conflict(
                "PROFILE_UNCONFIRMED",
                "请先与学员确认伤病或运动限制，未知答案不能直接交付。",
                {"health.status": ["需要确认"]},
            )
        )
    if profile["health"].get("status") == "known" and not risk_acknowledgement:
        conflicts.append(
            conflict("RISK_REVIEW_REQUIRED", "请说明本计划如何处理学员已告知的限制。")
        )
    if draft.kind == "nutrition" and profile["diet"].get("allergies") == "unknown":
        conflicts.append(
            conflict(
                "PROFILE_UNCONFIRMED",
                "请先与学员确认过敏情况。",
                {"diet.allergies": ["需要确认"]},
            )
        )
    if (
        draft.kind == "nutrition"
        and profile["diet"].get("allergies") == "known"
        and not risk_acknowledgement
    ):
        conflicts.append(
            conflict(
                "RISK_REVIEW_REQUIRED", "请说明本计划如何处理学员已告知的食物过敏。"
            )
        )
    today = datetime.now(ZoneInfo("Asia/Shanghai")).date()
    started = category_started(db, draft.student_id, draft.kind, today)
    if effective_from == today and started:
        conflicts.append(
            conflict("CATEGORY_STARTED", "该类别今天已有执行记录，最早从次日起变更。")
        )
    if draft.starts_on is None or draft.ends_on is None:
        conflicts.append(conflict("PLAN_DATES_REQUIRED", "请填写计划起止日期。"))
    elif (
        draft.starts_on < today
        or draft.ends_on < draft.starts_on
        or (draft.ends_on - draft.starts_on).days > 90
        or effective_from != draft.starts_on
    ):
        conflicts.append(
            conflict(
                "INVALID_PLAN_DATES",
                "新计划须从今天或之后开始，生效日与起始日一致，范围最多91天。",
            )
        )
    adapter = training if draft.kind == "training" else nutrition
    detail, content_conflicts, resources = adapter.inspect_content(db, draft)
    conflicts.extend(content_conflicts)
    result = {
        "kind": draft.kind,
        "studentId": str(draft.student_id),
        "effectiveFrom": effective_from.isoformat(),
        "profileSnapshot": profile,
        **detail,
        "conflicts": conflicts,
    }
    windows = list(
        db.scalars(
            select(PlanWindow).where(
                PlanWindow.student_id == draft.student_id, PlanWindow.kind == draft.kind
            )
        )
    )
    replacement = next(
        (window for window in windows if window.version_id == replace_version_id), None
    )
    source = db.get(PlanVersion, replace_version_id) if replacement else None
    if replace_version_id is not None:
        if (
            replacement is None
            or source is None
            or source.relationship_id != draft.relationship_id
            or not draft.ends_on
            or replacement.effective_days.upper <= effective_from
            or replacement.effective_days.lower > draft.ends_on
        ):
            conflicts.append(
                conflict(
                    "REPLACEMENT_UNAVAILABLE",
                    "所选原版本已变化或不在替换范围，请刷新后重新选择。",
                )
            )
            replacement = None
        else:
            assert replacement is not None
            model = WorkoutSlot if draft.kind == "training" else NutritionDay
            removed = list(
                db.scalars(
                    select(model)
                    .where(
                        model.version_id == replacement.version_id,
                        model.day >= effective_from,
                        model.day >= replacement.effective_days.lower,
                        model.day < replacement.effective_days.upper,
                    )
                    .order_by(model.day)
                )
            )
            result["changes"] = [
                {
                    "date": item.day,
                    "action": "remove",
                    "description": f"截断原版本「{source.name}」："
                    + (
                        f"{item.title}（第{item.ordinal}次训练）"
                        if draft.kind == "training"
                        else "当日营养安排"
                    )
                    + "；新版本结束后旧安排不会恢复。",
                }
                for item in removed
            ] + result["changes"]
    for window in windows:
        if window is replacement:
            continue
        if (
            draft.starts_on
            and draft.ends_on
            and window.effective_days.lower <= draft.ends_on
            and window.effective_days.upper > draft.starts_on
        ):
            conflicts.append(
                conflict(
                    "PLAN_OVERLAP",
                    "已有同类计划占用此日期范围，需处理已有版本后重新预览。",
                )
            )
    basis = {
        "draftRevision": draft.revision,
        "relationshipId": str(draft.relationship_id),
        "effectiveFrom": effective_from.isoformat(),
        "replaceVersionId": str(replace_version_id) if replace_version_id else None,
        "today": today.isoformat(),
        "categoryStarted": started,
        "profile": profile,
        "resources": sorted(resources, key=lambda r: r["versionId"]),
        "riskAcknowledgement": risk_acknowledgement,
        "windows": sorted(
            [
                {"versionId": str(w.version_id), "days": str(w.effective_days)}
                for w in windows
            ],
            key=lambda w: w["versionId"],
        ),
    }
    return result, digest(json.dumps(basis, sort_keys=True))


@router.post(
    "/drafts/{draftId}/preview",
    response_model=PreviewView,
    operation_id="previewPlanDelivery",
    dependencies=WRITE,
)
def preview(draftId: UUID, body: PreviewInput, db: DB, token: Token = None):
    draft = access(db, token, draftId)
    if draft.revision != body.draftRevision:
        raise HTTPException(409, "REVISION_CONFLICT")
    result, fingerprint = preview_state(
        db, draft, body.effectiveFrom, body.riskAcknowledgement, body.replaceVersionId
    )
    if result["conflicts"]:
        return {**result, "previewId": None, "expiresAt": None}
    row = DeliveryPreview(
        draft_id=draft.id,
        effective_from=body.effectiveFrom,
        basis={
            "fingerprint": fingerprint,
            "riskAcknowledgement": body.riskAcknowledgement,
            "replaceVersionId": str(body.replaceVersionId)
            if body.replaceVersionId
            else None,
        },
        expires_at=datetime.now(UTC) + timedelta(minutes=10),
    )
    db.add(row)
    db.commit()
    return {**result, "previewId": row.id, "expiresAt": row.expires_at}
