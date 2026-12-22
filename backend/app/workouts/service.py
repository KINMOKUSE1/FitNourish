from zoneinfo import ZoneInfo

from fastapi import HTTPException
from sqlalchemy import select

from app.auth import current_account
from app.library.models import ExerciseVersion
from app.plans.delivery_models import WorkoutSlot
from app.plans.delivery_service import workout_views
from app.student_access import require_role, subject
from app.workouts.models import SetLog, WorkoutExercise, WorkoutLog
from app.workouts.statistics import load_summaries


def previous_performance(db, row, version):
    result = db.execute(
        select(WorkoutLog, WorkoutExercise)
        .join(WorkoutExercise, WorkoutExercise.workout_log_id == WorkoutLog.id)
        .join(
            ExerciseVersion, WorkoutExercise.exercise_version_id == ExerciseVersion.id
        )
        .where(
            WorkoutLog.student_id == row.student_id,
            WorkoutLog.id != row.id,
            WorkoutLog.performed_on <= row.performed_on,
            ExerciseVersion.item_id == version.item_id,
            ExerciseVersion.measure_kind == version.measure_kind,
            select(SetLog.set_no)
            .where(
                SetLog.workout_log_id == WorkoutLog.id,
                SetLog.exercise_order == WorkoutExercise.ordinal,
            )
            .exists(),
        )
        .order_by(
            WorkoutLog.performed_on.desc(),
            WorkoutLog.started_at.desc(),
            WorkoutLog.id.desc(),
            WorkoutExercise.ordinal.desc(),
        )
        .limit(1)
    ).first()
    if result is None:
        return None
    previous, entry = result
    sets = db.scalars(
        select(SetLog)
        .where(
            SetLog.workout_log_id == previous.id, SetLog.exercise_order == entry.ordinal
        )
        .order_by(SetLog.set_no)
    )
    return {
        "performedOn": previous.performed_on,
        "sets": [
            {"setNo": s.set_no, "kg": s.kg, "reps": s.reps, "seconds": s.seconds}
            for s in sets
        ],
    }


def access(db, token, identifier, *, write=False, include_removed=False):
    if write:
        actor = require_role(db, token)
        row = db.get(WorkoutLog, identifier)
        if row is None or row.student_id != actor.id:
            raise HTTPException(404, "RESOURCE_NOT_FOUND")
        if row.removed_at is not None and not include_removed:
            raise HTTPException(404, "RESOURCE_NOT_FOUND")
        return row, True
    actor = current_account(db, token, lock=False)
    if actor.must_change_password:
        raise HTTPException(403, "PASSWORD_CHANGE_REQUIRED")
    if actor.role not in ("student", "coach"):
        raise HTTPException(403, "ROLE_FORBIDDEN")
    row = db.get(WorkoutLog, identifier)
    if row is None:
        raise HTTPException(404, "RESOURCE_NOT_FOUND")
    relation = subject(db, token, row.student_id)
    db.refresh(row)
    if row.removed_at is not None and not include_removed:
        raise HTTPException(404, "RESOURCE_NOT_FOUND")
    return row, relation is None or relation.id == row.relationship_id


def view(db, row, include_plan=True, *, summary=None):
    counts = summary if summary is not None else load_summaries(db, [row.id])[row.id]
    entries = list(
        db.scalars(
            select(WorkoutExercise)
            .where(WorkoutExercise.workout_log_id == row.id)
            .order_by(WorkoutExercise.ordinal)
        )
    )
    actuals = list(
        db.scalars(
            select(SetLog)
            .where(SetLog.workout_log_id == row.id)
            .order_by(SetLog.exercise_order, SetLog.set_no)
        )
    )
    plan = (
        workout_views(db, [db.get(WorkoutSlot, row.slot_id)])[0]
        if include_plan and row.slot_id
        else None
    )
    exercises = []
    for entry in entries:
        version = db.get(ExerciseVersion, entry.exercise_version_id)
        exercises.append(
            {
                "exerciseOrder": entry.ordinal,
                "exerciseVersionId": version.id,
                "exerciseId": version.item_id,
                "name": version.name,
                "measureKind": version.measure_kind,
                "expectedSets": entry.expected_sets if include_plan else None,
                "targetSets": plan["exercises"][entry.ordinal - 1]["sets"]
                if plan
                else None,
                "previous": previous_performance(db, row, version),
                "sets": [
                    {
                        "setNo": s.set_no,
                        "kg": s.kg,
                        "reps": s.reps,
                        "seconds": s.seconds,
                    }
                    for s in actuals
                    if s.exercise_order == entry.ordinal
                ],
            }
        )
    return {
        "id": row.id,
        "slotId": row.slot_id if include_plan else None,
        "performedOn": row.performed_on,
        "title": row.title if include_plan or row.slot_id is None else "训练记录",
        "status": row.status,
        "revision": row.revision,
        "notes": row.notes,
        "startedAt": row.started_at,
        "endedAt": row.ended_at,
        "isBackfill": row.performed_on
        < row.started_at.astimezone(ZoneInfo("Asia/Shanghai")).date(),
        "exercises": exercises,
        "canDiscuss": include_plan and row.relationship_id is not None,
        "summary": {
            **counts,
            "plannedSets": counts["plannedSets"] if include_plan else None,
        },
    }


def calendar_actuals(db, slot_ids):
    logs = list(
        db.scalars(
            select(WorkoutLog).where(
                WorkoutLog.slot_id.in_(slot_ids), WorkoutLog.removed_at.is_(None)
            )
        )
    )
    totals = load_summaries(db, [row.id for row in logs])
    return {
        row.slot_id: {
            "id": row.id,
            "slotId": row.slot_id,
            "status": row.status,
            "savedSets": totals[row.id]["savedSets"],
            "plannedSets": totals[row.id]["plannedSets"],
            "volumeKg": totals[row.id]["volumeKg"],
        }
        for row in logs
    }


def calendar_log_summaries(db, student_id, from_date, to, relation=None):
    logs = list(
        db.scalars(
            select(WorkoutLog)
            .where(
                WorkoutLog.student_id == student_id,
                WorkoutLog.removed_at.is_(None),
                WorkoutLog.performed_on >= from_date,
                WorkoutLog.performed_on <= to,
            )
            .order_by(WorkoutLog.performed_on, WorkoutLog.created_at, WorkoutLog.id)
        )
    )
    totals = load_summaries(db, [row.id for row in logs])
    return [
        {
            "id": row.id,
            "day": row.performed_on,
            "title": row.title
            if relation is None
            or relation.id == row.relationship_id
            or row.slot_id is None
            else "训练记录",
            "status": row.status,
            "savedSets": totals[row.id]["savedSets"],
            "volumeKg": totals[row.id]["volumeKg"],
        }
        for row in logs
    ]
