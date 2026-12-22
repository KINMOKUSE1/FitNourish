from datetime import date, timedelta
from typing import Annotated
from uuid import UUID, uuid4
from zoneinfo import ZoneInfo

from fastapi import APIRouter, Header, HTTPException, Security
from sqlalchemy import select

from app.auth import DB, WRITE, error_responses, session_cookie
from app.business_time import today
from app.idempotency import Intent
from app.plans.delivery_models import PlanVersion, PlanWindow
from app.plans.delivery_service import version_access, version_view
from app.plans.models import PlanDraft
from app.plans.occupancy import category_started
from app.plans.schemas import (
    DraftView,
    NutritionContent,
    TrainingContent,
    VersionCopy,
    VersionView,
    WithdrawInput,
)
from app.plans.service import view
from app.plans.windows import truncate_window
from app.student_access import coached_student, require_role

router = APIRouter(prefix="/api/v1", responses=error_responses(401, 403, 404, 409, 422))
Token = Annotated[str | None, Security(session_cookie)]
Key = Annotated[str, Header(alias="Idempotency-Key", min_length=1, max_length=200)]


@router.post(
    "/plan-versions/{versionId}/copy",
    response_model=DraftView,
    status_code=201,
    operation_id="copyPlanVersion",
    dependencies=WRITE,
)
def copy_version(
    versionId: UUID, body: VersionCopy, db: DB, key: Key, token: Token = None
):
    require_role(db, token, "coach", lock=False)
    version = version_access(db, token, versionId)
    relation = coached_student(db, token, version.student_id, version.relationship_id)
    intent = Intent.from_payload(
        relation.coach_id,
        "copyPlanVersion",
        key,
        {"versionId": str(versionId), **body.model_dump(mode="json")},
    )
    previous = intent.recall(db)
    if previous is not None:
        row = db.get(PlanDraft, previous)
        if row is None or row.discarded_at is not None:
            raise HTTPException(409, "RESOURCE_ARCHIVED")
        return view(row, db)
    shift = body.startsOn - version.original_start

    def clone(value):
        if isinstance(value, list):
            return [clone(item) for item in value]
        if isinstance(value, dict):
            return {
                key: str(uuid4())
                if key == "id"
                else (date.fromisoformat(item) + shift).isoformat()
                if key == "day" and item
                else clone(item)
                for key, item in value.items()
            }
        return value

    schema = TrainingContent if version.kind == "training" else NutritionContent
    content = schema.model_validate(clone(version.content_snapshot))
    row = PlanDraft(
        student_id=version.student_id,
        relationship_id=relation.id,
        author_id=relation.coach_id,
        kind=version.kind,
        name=body.name,
        starts_on=body.startsOn,
        ends_on=version.original_end + shift,
        content=content.model_dump(mode="json"),
    )
    db.add(row)
    db.flush()
    intent.record(db, row.id)
    db.commit()
    return view(row, db)


@router.post(
    "/plan-versions/{versionId}/withdraw",
    response_model=VersionView,
    operation_id="withdrawPlanVersion",
    dependencies=WRITE,
)
def withdraw(
    versionId: UUID, body: WithdrawInput, db: DB, key: Key, token: Token = None
):
    require_role(db, token, "coach", lock=False)
    version = version_access(db, token, versionId)
    relation = coached_student(db, token, version.student_id, version.relationship_id)
    intent = Intent.from_payload(
        relation.coach_id,
        "withdrawPlanVersion",
        key,
        {"versionId": str(versionId), **body.model_dump(mode="json")},
    )
    if intent.recall(db) is not None:
        return version_view(db, version)
    window = db.get(PlanWindow, version.id)
    if window is None:
        raise HTTPException(409, "PLAN_WINDOW_CHANGED")
    days = window.effective_days
    assert days.lower is not None and days.upper is not None
    if (
        days.lower != body.expectedEffectiveFrom
        or days.upper - timedelta(days=1) != body.expectedEffectiveTo
    ):
        raise HTTPException(409, "PLAN_WINDOW_CHANGED")
    if body.effectiveFrom < today() or body.effectiveFrom >= days.upper:
        raise HTTPException(422, "INVALID_WITHDRAW_DATE")
    if body.effectiveFrom == today() and category_started(
        db, version.student_id, version.kind, today()
    ):
        raise HTTPException(409, "CATEGORY_STARTED")
    truncate_window(db, window, body.effectiveFrom, relation.coach_id, "withdraw")
    intent.record(db, version.id)
    db.commit()
    return version_view(db, version)


def stop_relationship_plans(db, relationship, actor_id):
    """Caller holds the stable student lock; retain immutable versions and past days."""
    stop_day = relationship.ended_at.astimezone(ZoneInfo("Asia/Shanghai")).date()
    windows = db.scalars(
        select(PlanWindow)
        .join(PlanVersion, PlanWindow.version_id == PlanVersion.id)
        .where(PlanVersion.relationship_id == relationship.id)
    )
    for window in windows:
        previous = window.effective_days
        if previous.upper <= stop_day:
            continue
        truncate_window(db, window, stop_day, actor_id, "relationship_end")
