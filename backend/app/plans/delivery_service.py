from fastapi import HTTPException
from sqlalchemy import select

from app.auth import current_account
from app.library.models import ExerciseVersion
from app.plans.delivery_models import PlanVersion, PrescribedSet, WorkoutSlot
from app.plans.nutrition import day_views
from app.plans.nutrition_models import NutritionDay
from app.student_access import coached_student, require_role


def subject(db, token, student_id, expected=None):
    actor = current_account(db, token, lock=False)
    if actor.role == "student":
        actor = require_role(db, token)
        if actor.id != student_id:
            raise HTTPException(404, "RESOURCE_NOT_FOUND")
        return None
    if actor.role == "coach":
        return coached_student(db, token, student_id, expected)
    raise HTTPException(403, "ROLE_FORBIDDEN")


def version_access(db, token, identifier):
    actor = current_account(db, token, lock=False)
    if actor.role not in ("student", "coach"):
        raise HTTPException(403, "ROLE_FORBIDDEN")
    row = db.get(PlanVersion, identifier)
    if row is None:
        raise HTTPException(404, "RESOURCE_NOT_FOUND")
    relation = subject(db, token, row.student_id)
    if relation is not None and relation.id != row.relationship_id:
        raise HTTPException(404, "RESOURCE_NOT_FOUND")
    return row


def workout_views(db, slots):
    result = {
        slot.id: {
            "id": slot.id,
            "day": slot.day,
            "ordinal": slot.ordinal,
            "title": slot.title,
            "exercises": [],
        }
        for slot in slots
    }
    groups = {}
    rows = db.execute(
        select(PrescribedSet, ExerciseVersion)
        .join(ExerciseVersion, PrescribedSet.exercise_version_id == ExerciseVersion.id)
        .where(PrescribedSet.slot_id.in_(result))
        .order_by(
            PrescribedSet.slot_id, PrescribedSet.exercise_order, PrescribedSet.set_no
        )
    )
    for prescribed, exercise in rows:
        key = (prescribed.slot_id, prescribed.exercise_order)
        if key not in groups:
            group = {
                "exerciseOrder": prescribed.exercise_order,
                "exerciseId": exercise.item_id,
                "exerciseVersionId": exercise.id,
                "name": exercise.name,
                "measureKind": exercise.measure_kind,
                "instructions": exercise.instructions,
                "sets": [],
            }
            groups[key] = group
            result[prescribed.slot_id]["exercises"].append(group)
        groups[key]["sets"].append(
            {
                "id": prescribed.id,
                "setNo": prescribed.set_no,
                "kg": float(prescribed.target_kg)
                if prescribed.target_kg is not None
                else None,
                "reps": prescribed.target_reps,
                "seconds": prescribed.target_seconds,
                "restSeconds": prescribed.rest_seconds,
            }
        )
    return list(result.values())


def version_view(db, row):
    if row.kind == "nutrition":
        days = list(
            db.scalars(
                select(NutritionDay)
                .where(NutritionDay.version_id == row.id)
                .order_by(NutritionDay.day)
            )
        )
        return {
            "id": row.id,
            "studentId": row.student_id,
            "relationshipId": row.relationship_id,
            "kind": row.kind,
            "name": row.name,
            "start": row.original_start,
            "end": row.original_end,
            "publishedAt": row.published_at,
            "profileSnapshot": row.profile_snapshot,
            "contentSnapshot": row.content_snapshot,
            "days": day_views(db, days),
        }
    slots = list(
        db.scalars(
            select(WorkoutSlot)
            .where(WorkoutSlot.version_id == row.id)
            .order_by(WorkoutSlot.day, WorkoutSlot.ordinal)
        )
    )
    return {
        "id": row.id,
        "studentId": row.student_id,
        "relationshipId": row.relationship_id,
        "kind": row.kind,
        "name": row.name,
        "start": row.original_start,
        "end": row.original_end,
        "publishedAt": row.published_at,
        "profileSnapshot": row.profile_snapshot,
        "contentSnapshot": row.content_snapshot,
        "workouts": workout_views(db, slots),
    }
