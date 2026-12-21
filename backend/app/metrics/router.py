import base64
import binascii
import json
from datetime import UTC, datetime, time, timedelta
from decimal import Decimal
from typing import Annotated
from uuid import UUID
from zoneinfo import ZoneInfo

from fastapi import APIRouter, Header, HTTPException, Query, Security
from sqlalchemy import select, tuple_

from app.auth import DB, WRITE, current_account, digest, error_responses, session_cookie
from app.metrics.models import Goal
from app.metrics.schemas import (
    GoalCreate,
    GoalPage,
    GoalView,
    MeasurementCreate,
    MeasurementEdit,
    MeasurementPage,
    MeasurementRecord,
    Metric,
)
from app.pagination import Limit
from app.profiles.models import Measurement, StudentProfile
from app.relations.models import RequestReceipt
from app.student_access import coached_student, require_role

router = APIRouter(prefix="/api/v1", responses=error_responses(401, 403, 404, 409, 422))
Token = Annotated[str | None, Security(session_cookie)]


def student_access(db, token, student_id, *, write=False, relationship_id=None):
    actor = current_account(db, token, lock=False)
    if actor.must_change_password:
        raise HTTPException(403, "PASSWORD_CHANGE_REQUIRED")
    if actor.role == "student":
        actor = require_role(db, token)
        if actor.id != student_id:
            raise HTTPException(404, "RESOURCE_NOT_FOUND")
    elif actor.role == "coach" and not write:
        coached_student(db, token, student_id, relationship_id)
    else:
        raise HTTPException(403, "ROLE_FORBIDDEN")


def advance_profile(db, student_id):
    profile = db.get(StudentProfile, student_id)
    if profile is None:
        profile = StudentProfile(
            student_id=student_id,
            training={},
            diet={},
            limitations={},
            resume_step="basic",
            revision=0,
        )
        db.add(profile)
    profile.revision += 1
    profile.updated_at = datetime.now(UTC)
    return profile


def measurement_view(row):
    return {
        "id": row.id,
        "metric": row.metric,
        "value": float(row.value),
        "measuredAt": row.measured_at,
        "revision": row.revision,
    }


def chronological_page(db, statement, model, clock, limit, cursor):
    if cursor:
        try:
            when, identifier = json.loads(
                base64.b64decode(cursor, altchars=b"-_", validate=True)
            )
            stamp = datetime.fromisoformat(when)
            if stamp.tzinfo is None:
                raise ValueError("Timezone required")
            statement = statement.where(
                tuple_(clock, model.id) < tuple_(stamp, UUID(identifier))
            )
        except (ValueError, TypeError, binascii.Error):
            raise HTTPException(422, "INVALID_CURSOR") from None
    rows = list(
        db.scalars(statement.order_by(clock.desc(), model.id.desc()).limit(limit + 1))
    )
    next_cursor = None
    if len(rows) > limit:
        last = rows[limit - 1]
        next_cursor = base64.urlsafe_b64encode(
            json.dumps([getattr(last, clock.key).isoformat(), str(last.id)]).encode()
        ).decode()
    return rows[:limit], next_cursor


@router.post(
    "/students/{studentId}/measurements",
    status_code=201,
    response_model=MeasurementRecord,
    operation_id="createMeasurement",
    dependencies=WRITE,
)
def create_measurement(
    studentId: UUID,
    body: MeasurementCreate,
    db: DB,
    token: Token = None,
    key: Annotated[
        str | None, Header(alias="Idempotency-Key", min_length=1, max_length=200)
    ] = None,
):
    student_access(db, token, studentId, write=True)
    request_digest = digest(
        json.dumps(
            {"studentId": str(studentId), **body.model_dump(mode="json")},
            sort_keys=True,
        )
    )
    if key is not None:
        receipt = db.scalar(
            select(RequestReceipt).where(
                RequestReceipt.account_id == studentId,
                RequestReceipt.operation == "createMeasurement",
                RequestReceipt.key == key,
            )
        )
        if receipt:
            if receipt.request_digest != request_digest:
                raise HTTPException(409, "KEY_REUSED")
            return measurement_view(db.get(Measurement, receipt.resource_id))
    advance_profile(db, studentId)
    row = Measurement(
        student_id=studentId,
        metric=body.metric,
        value=Decimal(str(body.value)).quantize(Decimal("0.01")),
        measured_at=body.measuredAt,
    )
    db.add(row)
    db.flush()
    if key is not None:
        db.add(
            RequestReceipt(
                account_id=studentId,
                operation="createMeasurement",
                key=key,
                request_digest=request_digest,
                resource_id=row.id,
            )
        )
    db.commit()
    return measurement_view(row)


@router.get(
    "/students/{studentId}/measurements",
    response_model=MeasurementPage,
    operation_id="listMeasurements",
)
def list_measurements(
    studentId: UUID,
    db: DB,
    token: Token = None,
    metric: Metric | None = None,
    limit: Limit = 20,
    cursor: Annotated[str | None, Query(max_length=256)] = None,
    relationshipId: UUID | None = None,
):
    student_access(db, token, studentId, relationship_id=relationshipId)
    statement = select(Measurement).where(Measurement.student_id == studentId)
    if metric:
        statement = statement.where(Measurement.metric == metric)
    rows, next_cursor = chronological_page(
        db, statement, Measurement, Measurement.measured_at, limit, cursor
    )
    return {"items": [measurement_view(row) for row in rows], "nextCursor": next_cursor}


@router.patch(
    "/measurements/{measurementId}",
    response_model=MeasurementRecord,
    operation_id="correctMeasurement",
    dependencies=WRITE,
)
def correct_measurement(
    measurementId: UUID, body: MeasurementEdit, db: DB, token: Token = None
):
    actor = require_role(db, token)
    row = db.scalar(
        select(Measurement).where(
            Measurement.id == measurementId, Measurement.student_id == actor.id
        )
    )
    if row is None:
        raise HTTPException(404, "RESOURCE_NOT_FOUND")
    if row.revision != body.revision:
        raise HTTPException(409, "REVISION_CONFLICT")
    if row.metric != body.metric:
        raise HTTPException(422, "IMMUTABLE_METRIC")
    row.value = Decimal(str(body.value)).quantize(Decimal("0.01"))
    row.measured_at = body.measuredAt
    row.revision += 1
    row.updated_at = datetime.now(UTC)
    advance_profile(db, row.student_id)
    db.commit()
    return measurement_view(row)


def goal_view(row):
    return {
        "id": row.id,
        "primaryGoal": row.primary_goal,
        "baselineKg": float(row.baseline_kg) if row.baseline_kg is not None else None,
        "targetWeightKg": float(row.target_kg) if row.target_kg is not None else None,
        "startsOn": row.starts_on,
        "deadline": row.deadline,
        "otherGoals": row.other_goals,
        "endedAt": row.ended_at,
        "createdAt": row.created_at,
    }


def goal_progress(db, student_id, current):
    latest = db.scalar(
        select(Measurement)
        .where(Measurement.student_id == student_id, Measurement.metric == "weight_kg")
        .order_by(
            Measurement.measured_at.desc(),
            Measurement.updated_at.desc(),
            Measurement.id.desc(),
        )
        .limit(1)
    )
    baseline = current.baseline_kg if current else None
    target = current.target_kg if current else None
    value = latest.value if latest else None
    percent = None
    if current is None:
        mode = "no_stage"
    elif target is None:
        mode = "no_target"
    elif baseline is None:
        mode = "no_baseline"
    elif value is None:
        mode = "no_latest"
    elif baseline == target:
        mode = "maintain"
    else:
        mode = "progress"
        percent = float(
            max(
                Decimal(0),
                min(Decimal(100), (value - baseline) / (target - baseline) * 100),
            ).quantize(Decimal("0.1"))
        )
    return {
        "mode": mode,
        "baselineKg": float(baseline) if baseline is not None else None,
        "latestKg": float(value) if value is not None else None,
        "targetKg": float(target) if target is not None else None,
        "progressPercent": percent,
        "actualChangeKg": float(value - baseline)
        if value is not None and baseline is not None
        else None,
        "daysRemaining": (
            current.deadline - datetime.now(ZoneInfo("Asia/Shanghai")).date()
        ).days
        if current and current.deadline
        else None,
    }


@router.post(
    "/students/{studentId}/goals",
    response_model=GoalView,
    status_code=201,
    operation_id="createGoalStage",
    dependencies=WRITE,
)
def create_goal(
    studentId: UUID,
    body: GoalCreate,
    db: DB,
    key: Annotated[str, Header(alias="Idempotency-Key", min_length=1, max_length=200)],
    token: Token = None,
):
    student_access(db, token, studentId, write=True)
    request_digest = digest(
        json.dumps(
            {"studentId": str(studentId), **body.model_dump(mode="json")},
            sort_keys=True,
        )
    )
    receipt = db.scalar(
        select(RequestReceipt).where(
            RequestReceipt.account_id == studentId,
            RequestReceipt.operation == "createGoalStage",
            RequestReceipt.key == key,
        )
    )
    if receipt:
        if receipt.request_digest != request_digest:
            raise HTTPException(409, "KEY_REUSED")
        return goal_view(db.get(Goal, receipt.resource_id))
    current = db.scalar(
        select(Goal).where(Goal.student_id == studentId, Goal.ended_at.is_(None))
    )
    if (current.id if current else None) != body.expectedCurrentId:
        raise HTTPException(409, "GOAL_CHANGED")
    if current and body.startsOn < current.starts_on:
        raise HTTPException(409, "GOAL_START_CONFLICT")
    cutoff = datetime.combine(
        body.startsOn + timedelta(days=1), time.min, ZoneInfo("Asia/Shanghai")
    )
    baseline = db.scalar(
        select(Measurement)
        .where(
            Measurement.student_id == studentId,
            Measurement.metric == "weight_kg",
            Measurement.measured_at < cutoff,
        )
        .order_by(
            Measurement.measured_at.desc(),
            Measurement.updated_at.desc(),
            Measurement.id.desc(),
        )
        .limit(1)
    )
    if current:
        current.ended_at = datetime.now(UTC)
        db.flush()
    row = Goal(
        student_id=studentId,
        primary_goal=body.primaryGoal,
        baseline_kg=baseline.value if baseline else None,
        target_kg=Decimal(str(body.targetWeightKg)).quantize(Decimal("0.01"))
        if body.targetWeightKg is not None
        else None,
        starts_on=body.startsOn,
        deadline=body.deadline,
        other_goals=body.otherGoals,
    )
    db.add(row)
    profile = advance_profile(db, studentId)
    profile.primary_goal = body.primaryGoal
    profile.target_weight_kg = row.target_kg
    profile.goal_deadline = body.deadline
    profile.other_goals = body.otherGoals
    db.flush()
    db.add(
        RequestReceipt(
            account_id=studentId,
            operation="createGoalStage",
            key=key,
            request_digest=request_digest,
            resource_id=row.id,
        )
    )
    db.commit()
    return goal_view(row)


@router.get(
    "/students/{studentId}/goals",
    response_model=GoalPage,
    operation_id="listGoalStages",
)
def list_goals(
    studentId: UUID,
    db: DB,
    token: Token = None,
    limit: Limit = 20,
    cursor: Annotated[str | None, Query(max_length=256)] = None,
    relationshipId: UUID | None = None,
):
    student_access(db, token, studentId, relationship_id=relationshipId)
    current = db.scalar(
        select(Goal).where(Goal.student_id == studentId, Goal.ended_at.is_(None))
    )
    rows, next_cursor = chronological_page(
        db,
        select(Goal).where(Goal.student_id == studentId),
        Goal,
        Goal.created_at,
        limit,
        cursor,
    )
    return {
        "current": goal_view(current) if current else None,
        "items": [goal_view(row) for row in rows],
        "summary": goal_progress(db, studentId, current),
        "nextCursor": next_cursor,
    }
