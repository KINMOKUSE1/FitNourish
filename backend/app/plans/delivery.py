from datetime import UTC, date, datetime, timedelta
from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Header, HTTPException, Query, Security
from sqlalchemy import or_, select
from sqlalchemy.dialects.postgresql import Range
from sqlalchemy.exc import IntegrityError

from app.auth import DB, WRITE, error_responses, session_cookie
from app.idempotency import Intent
from app.meals.models import MealLog
from app.meals.service import calendar_totals as nutrition_calendar_totals
from app.meals.service import day_view as nutrition_recording_day
from app.pagination import Cursor, Limit, page
from app.plans import nutrition, training
from app.plans.delivery_models import (
    PlanEvent,
    PlanVersion,
    PlanWindow,
    WorkoutSlot,
)
from app.plans.delivery_service import (
    version_access,
    version_view,
    workout_views,
)
from app.plans.models import DeliveryPreview
from app.plans.nutrition_models import MealSlot, NutritionDay
from app.plans.preview import preview_state
from app.plans.schemas import (
    CalendarView,
    DeliverInput,
    VersionPage,
    VersionView,
)
from app.plans.service import access
from app.plans.windows import truncate_window
from app.student_access import subject
from app.workouts.models import WorkoutLog
from app.workouts.service import calendar_actuals, calendar_log_summaries

router = APIRouter(prefix="/api/v1", responses=error_responses(401, 403, 404, 409, 422))
Token = Annotated[str | None, Security(session_cookie)]


@router.post(
    "/drafts/{draftId}/deliver",
    response_model=VersionView,
    status_code=201,
    operation_id="deliverPlan",
    dependencies=WRITE,
)
def deliver(
    draftId: UUID,
    body: DeliverInput,
    db: DB,
    key: Annotated[str, Header(alias="Idempotency-Key", min_length=1, max_length=200)],
    token: Token = None,
):
    draft = access(db, token, draftId)
    intent = Intent.from_payload(
        draft.author_id,
        "deliverPlan",
        key,
        {"draftId": str(draftId), **body.model_dump(mode="json")},
    )
    previous = intent.recall(db)
    if previous is not None:
        return version_view(db, db.get(PlanVersion, previous))
    if (
        db.scalar(select(PlanVersion.id).where(PlanVersion.draft_id == draft.id))
        is not None
    ):
        raise HTTPException(409, "DRAFT_DELIVERED")
    preview = db.get(DeliveryPreview, body.previewId)
    if (
        preview is None
        or preview.draft_id != draft.id
        or preview.expires_at <= datetime.now(UTC)
        or draft.revision != body.draftRevision
    ):
        raise HTTPException(409, "PREVIEW_STALE")
    state, current_fingerprint = preview_state(
        db,
        draft,
        preview.effective_from,
        preview.basis["riskAcknowledgement"],
        UUID(preview.basis["replaceVersionId"])
        if preview.basis.get("replaceVersionId")
        else None,
    )
    if state["conflicts"] or current_fingerprint != preview.basis["fingerprint"]:
        raise HTTPException(409, "PREVIEW_STALE")
    if preview.basis.get("replaceVersionId"):
        old = db.get(PlanWindow, UUID(preview.basis["replaceVersionId"]))
        assert old is not None
        truncate_window(db, old, preview.effective_from, draft.author_id, "replace")
        db.flush()
    row = PlanVersion(
        draft_id=draft.id,
        student_id=draft.student_id,
        relationship_id=draft.relationship_id,
        kind=draft.kind,
        name=draft.name,
        original_start=preview.effective_from,
        original_end=draft.ends_on,
        profile_snapshot=state["profileSnapshot"],
        content_snapshot=draft.content,
        risk_acknowledgement=preview.basis["riskAcknowledgement"],
    )
    db.add(row)
    db.flush()
    days = Range(row.original_start, row.original_end + timedelta(days=1), bounds="[)")
    db.add(
        PlanWindow(
            version_id=row.id,
            student_id=row.student_id,
            kind=row.kind,
            effective_days=days,
        )
    )
    adapter = training if draft.kind == "training" else nutrition
    adapter.materialize(db, row, draft)
    db.add(
        PlanEvent(
            version_id=row.id, actor_id=draft.author_id, action="publish", new_days=days
        )
    )
    intent.record(db, row.id)
    try:
        db.commit()
    except IntegrityError as error:
        db.rollback()
        if getattr(error.orig, "sqlstate", None) in ("23P01", "23505"):
            raise HTTPException(409, "PLAN_CONFLICT") from None
        raise
    return version_view(db, row)


@router.get(
    "/plan-versions/{versionId}",
    response_model=VersionView,
    operation_id="getPlanVersion",
)
def get_version(versionId: UUID, db: DB, token: Token = None):
    return version_view(db, version_access(db, token, versionId))


@router.get(
    "/students/{studentId}/plan-versions",
    response_model=VersionPage,
    operation_id="listPlanVersions",
)
def list_versions(
    studentId: UUID,
    db: DB,
    token: Token = None,
    relationshipId: UUID | None = None,
    limit: Limit = 20,
    cursor: Cursor = None,
):
    relation = subject(db, token, studentId, relationshipId)
    statement = select(PlanVersion).where(PlanVersion.student_id == studentId)
    if relation is not None:
        statement = statement.where(PlanVersion.relationship_id == relation.id)
    rows, cursor = page(db, statement, PlanVersion, limit, cursor)
    return {"items": [version_view(db, row) for row in rows], "nextCursor": cursor}


@router.get(
    "/students/{studentId}/calendar",
    response_model=CalendarView,
    operation_id="getStudentCalendar",
)
def calendar(
    studentId: UUID,
    from_date: Annotated[date, Query(alias="from")],
    to: date,
    db: DB,
    token: Token = None,
    relationshipId: UUID | None = None,
):
    relation = subject(db, token, studentId, relationshipId)
    if to < from_date or (to - from_date).days > 92:
        raise HTTPException(422, "INVALID_CALENDAR_RANGE")
    statement = (
        select(WorkoutSlot)
        .outerjoin(PlanWindow, WorkoutSlot.version_id == PlanWindow.version_id)
        .join(PlanVersion, PlanVersion.id == WorkoutSlot.version_id)
        .where(
            WorkoutSlot.student_id == studentId,
            WorkoutSlot.day >= from_date,
            WorkoutSlot.day <= to,
            or_(
                PlanWindow.effective_days.contains(WorkoutSlot.day),
                select(WorkoutLog.id)
                .where(
                    WorkoutLog.slot_id == WorkoutSlot.id,
                    WorkoutLog.removed_at.is_(None),
                )
                .exists(),
            ),
        )
        .order_by(WorkoutSlot.day, WorkoutSlot.ordinal)
    )
    if relation is not None:
        statement = statement.where(PlanVersion.relationship_id == relation.id)
    slots = list(db.scalars(statement))
    details = workout_views(db, slots)
    actuals = calendar_actuals(db, [slot.id for slot in slots])
    items = {}
    for slot, detail in zip(slots, details, strict=True):
        key = (slot.day, slot.version_id)
        if key not in items:
            items[key] = {
                "kind": "training",
                "day": slot.day,
                "versionId": slot.version_id,
                "workouts": [],
                "actual": None,
            }
        items[key]["workouts"].append(detail)
        if slot.id in actuals:
            items[key]["actual"] = [*(items[key]["actual"] or []), actuals[slot.id]]
    nutrition_query = (
        select(NutritionDay)
        .outerjoin(PlanWindow, NutritionDay.version_id == PlanWindow.version_id)
        .join(PlanVersion, PlanVersion.id == NutritionDay.version_id)
        .where(
            NutritionDay.student_id == studentId,
            NutritionDay.day >= from_date,
            NutritionDay.day <= to,
            or_(
                PlanWindow.effective_days.contains(NutritionDay.day),
                select(MealLog.id)
                .join(MealSlot, MealLog.meal_slot_id == MealSlot.id)
                .where(
                    MealSlot.nutrition_day_id == NutritionDay.id,
                    MealLog.removed_at.is_(None),
                )
                .exists(),
            ),
        )
        .order_by(NutritionDay.day)
    )
    if relation is not None:
        nutrition_query = nutrition_query.where(
            PlanVersion.relationship_id == relation.id
        )
    days = list(db.scalars(nutrition_query))
    for day, detail in zip(days, nutrition.day_views(db, days), strict=True):
        recorded = nutrition_recording_day(db, studentId, day.day, relation)
        window = db.get(PlanWindow, day.version_id)
        if window is None or not window.effective_days.contains(day.day):
            retained_ids = set(
                db.scalars(
                    select(MealLog.meal_slot_id)
                    .join(MealSlot, MealLog.meal_slot_id == MealSlot.id)
                    .where(
                        MealSlot.nutrition_day_id == day.id,
                        MealLog.removed_at.is_(None),
                    )
                )
            )
            detail["meals"] = [
                meal for meal in detail["meals"] if meal["id"] in retained_ids
            ]
            detail["planned"] = {
                key: sum(meal["planned"][key] for meal in detail["meals"])
                for key in nutrition.NUTRIENTS
            }
        items[(day.day, day.version_id)] = {
            "kind": "nutrition",
            "day": day.day,
            "versionId": day.version_id,
            "nutrition": detail,
            "actual": {
                "total": recorded["actual"],
                "recordedMeals": sum(
                    1 for meal in recorded["plannedMeals"] if meal["record"] is not None
                )
                + len(recorded["additionalRecords"]),
                "missingMeals": len(recorded["missingMealIds"]),
                "confirmed": recorded["confirmed"],
            }
            if recorded["actual"] is not None
            else None,
        }
    return {
        "studentId": studentId,
        "items": sorted(
            items.values(), key=lambda item: (item["day"], item["kind"] != "training")
        ),
        "actualWorkouts": calendar_log_summaries(
            db, studentId, from_date, to, relation
        ),
        "actualNutrition": nutrition_calendar_totals(db, studentId, from_date, to),
    }
