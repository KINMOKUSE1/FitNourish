from datetime import UTC, datetime
from decimal import Decimal
from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Header, HTTPException, Path, Query, Security
from sqlalchemy import delete, select

from app.auth import DB, WRITE, error_responses, session_cookie
from app.business_time import today
from app.idempotency import Intent, OptionalKey
from app.library.models import ExerciseVersion, LibraryItem
from app.pagination import Cursor, Limit
from app.plans.delivery_models import (
    PlanVersion,
    PlanWindow,
    PrescribedSet,
    WorkoutSlot,
)
from app.relations.models import Relationship
from app.student_access import require_role, subject
from app.workouts.history import history_page
from app.workouts.models import SetLog, WorkoutExercise, WorkoutLog
from app.workouts.schemas import (
    ActualInput,
    AutonomousWorkoutCreate,
    StatusInput,
    WorkoutCreate,
    WorkoutPage,
    WorkoutRecordView,
)
from app.workouts.service import access, view
from app.workouts.statistics import load_summaries

router = APIRouter(prefix="/api/v1", responses=error_responses(401, 403, 404, 409, 422))
Token = Annotated[str | None, Security(session_cookie)]
Key = Annotated[str, Header(alias="Idempotency-Key", min_length=1, max_length=200)]
Position = Annotated[int, Path(ge=1, le=50)]


@router.post(
    "/workouts",
    response_model=WorkoutRecordView,
    status_code=201,
    operation_id="startWorkout",
    dependencies=WRITE,
)
def start(body: WorkoutCreate, db: DB, key: Key, token: Token = None):
    actor = require_role(db, token)
    intent = Intent.from_payload(
        actor.id, "startWorkout", key, body.model_dump(mode="json", exclude_unset=True)
    )
    previous = intent.recall(db)
    if previous is not None:
        saved = db.get(WorkoutLog, previous)
        if saved is None or saved.removed_at is not None:
            raise HTTPException(409, "RESOURCE_ARCHIVED")
        return view(db, saved)
    if body.performedOn > today():
        raise HTTPException(422, "FUTURE_WORKOUT_DATE")
    if isinstance(body, AutonomousWorkoutCreate):
        if not body.exercises:
            raise HTTPException(422, "EMPTY_WORKOUT")
        resources = []
        for entry in body.exercises:
            version = db.get(ExerciseVersion, entry.exerciseVersionId)
            item = db.get(LibraryItem, version.item_id) if version else None
            if (
                version is None
                or item is None
                or not item.enabled
                or version.number != item.revision
            ):
                raise HTTPException(409, "RESOURCE_CHANGED")
            resources.append(entry)
        relation = db.scalar(
            select(Relationship).where(
                Relationship.student_id == actor.id, Relationship.ended_at.is_(None)
            )
        )
        row = WorkoutLog(
            student_id=actor.id,
            relationship_id=relation.id if relation else None,
            performed_on=body.performedOn,
            title=body.title,
        )
        db.add(row)
        db.flush()
        for order, entry in enumerate(resources, 1):
            db.add(
                WorkoutExercise(
                    workout_log_id=row.id,
                    ordinal=order,
                    exercise_version_id=entry.exerciseVersionId,
                    expected_sets=entry.setCount,
                )
            )
        intent.record(db, row.id)
        db.commit()
        return view(db, row)
    slot = db.get(WorkoutSlot, body.slotId)
    if slot is None or slot.student_id != actor.id:
        raise HTTPException(404, "RESOURCE_NOT_FOUND")
    existing = db.scalar(select(WorkoutLog).where(WorkoutLog.slot_id == slot.id))
    if existing is not None and existing.removed_at is None:
        raise HTTPException(409, "WORKOUT_ALREADY_EXISTS")
    version = db.get(PlanVersion, slot.version_id)
    assert version is not None
    relation = db.get(Relationship, version.relationship_id)
    assert relation is not None
    window = db.get(PlanWindow, version.id)
    if existing is None:
        if window is None:
            raise HTTPException(409, "WORKOUT_UNAVAILABLE")
        assert window.effective_days.lower is not None
        assert window.effective_days.upper is not None
        if (
            relation.ended_at is not None
            or not window.effective_days.lower <= slot.day < window.effective_days.upper
            or slot.day > today()
        ):
            raise HTTPException(409, "WORKOUT_UNAVAILABLE")
    row = existing or WorkoutLog(
        student_id=actor.id,
        relationship_id=version.relationship_id,
        slot_id=slot.id,
        performed_on=body.performedOn,
        title=slot.title,
    )
    if existing is not None:
        row.removed_at = None
        row.status = "in_progress"
        row.performed_on = body.performedOn
        row.ended_at = None
        row.started_at = datetime.now(UTC)
        row.revision += 1
    db.add(row)
    db.flush()
    prescriptions = list(
        db.scalars(
            select(PrescribedSet)
            .where(PrescribedSet.slot_id == slot.id)
            .order_by(PrescribedSet.exercise_order, PrescribedSet.set_no)
        )
    )
    orders = {p.exercise_order for p in prescriptions}
    for order in sorted(orders):
        groups = [p for p in prescriptions if p.exercise_order == order]
        db.add(
            WorkoutExercise(
                workout_log_id=row.id,
                ordinal=order,
                exercise_version_id=groups[0].exercise_version_id,
                expected_sets=len(groups),
            )
        )
    intent.record(db, row.id)
    db.commit()
    return view(db, row)


@router.delete(
    "/workouts/{workoutId}",
    status_code=204,
    operation_id="removeWorkout",
    dependencies=WRITE,
)
def remove_workout(
    workoutId: UUID,
    revision: Annotated[int, Query(ge=1)],
    db: DB,
    key: Key,
    token: Token = None,
):
    row, _ = access(db, token, workoutId, write=True, include_removed=True)
    intent = Intent.from_payload(
        row.student_id,
        "removeWorkout",
        key,
        {"workoutId": str(row.id), "revision": revision},
    )
    if intent.recall(db) is not None:
        return
    if row.revision != revision:
        raise HTTPException(409, "REVISION_CONFLICT")
    row.removed_at = datetime.now(UTC)
    row.revision += 1
    row.notes = ""
    db.execute(delete(SetLog).where(SetLog.workout_log_id == row.id))
    db.execute(delete(WorkoutExercise).where(WorkoutExercise.workout_log_id == row.id))
    intent.record(db, row.id)
    db.commit()


@router.delete(
    "/workouts/{workoutId}/exercises/{exerciseOrder}/sets/{setNo}",
    response_model=WorkoutRecordView,
    operation_id="clearWorkoutSet",
    dependencies=WRITE,
)
def clear_set(
    workoutId: UUID,
    exerciseOrder: Position,
    setNo: Position,
    revision: Annotated[int, Query(ge=1)],
    db: DB,
    key: Key,
    token: Token = None,
):
    row, _ = access(db, token, workoutId, write=True)
    intent = Intent.from_payload(
        row.student_id,
        "clearWorkoutSet",
        key,
        {
            "workoutId": str(row.id),
            "exerciseOrder": exerciseOrder,
            "setNo": setNo,
            "revision": revision,
        },
    )
    if intent.recall(db) is not None:
        return view(db, row)
    if row.revision != revision:
        raise HTTPException(409, "REVISION_CONFLICT")
    actual = db.get(SetLog, (row.id, exerciseOrder, setNo))
    if actual is None:
        raise HTTPException(404, "RESOURCE_NOT_FOUND")
    db.delete(actual)
    row.status = "in_progress"
    row.ended_at = None
    row.revision += 1
    intent.record(db, row.id)
    db.commit()
    return view(db, row)


@router.get(
    "/workouts/{workoutId}", response_model=WorkoutRecordView, operation_id="getWorkout"
)
def get_workout(workoutId: UUID, db: DB, token: Token = None):
    row, include_plan = access(db, token, workoutId)
    return view(db, row, include_plan)


@router.put(
    "/workouts/{workoutId}/exercises/{exerciseOrder}/sets/{setNo}",
    response_model=WorkoutRecordView,
    operation_id="saveWorkoutSet",
    dependencies=WRITE,
)
def save_set(
    workoutId: UUID,
    exerciseOrder: Position,
    setNo: Position,
    body: ActualInput,
    db: DB,
    key: Key,
    token: Token = None,
):
    row, _ = access(db, token, workoutId, write=True)
    intent = Intent.from_payload(
        row.student_id,
        "saveWorkoutSet",
        key,
        {
            "workoutId": str(row.id),
            "exerciseOrder": exerciseOrder,
            "setNo": setNo,
            **body.model_dump(mode="json"),
        },
    )
    if intent.recall(db) is not None:
        return view(db, row)
    if row.revision != body.revision:
        raise HTTPException(409, "REVISION_CONFLICT")
    entry = db.get(WorkoutExercise, (row.id, exerciseOrder))
    if entry is None or setNo > entry.expected_sets:
        raise HTTPException(404, "RESOURCE_NOT_FOUND")
    version = db.get(ExerciseVersion, entry.exercise_version_id)
    assert version is not None
    modes = {
        "weighted_reps": "weighted",
        "bodyweight_reps": "bodyweight",
        "timed": "timed",
    }
    if body.exerciseVersionId != version.id or body.mode != modes[version.measure_kind]:
        raise HTTPException(422, "INVALID_SET_TARGET")
    actual = db.get(SetLog, (row.id, exerciseOrder, setNo))
    values = body.model_dump()
    if actual is None:
        actual = SetLog(
            workout_log_id=row.id, exercise_order=exerciseOrder, set_no=setNo
        )
        db.add(actual)
    actual.kg = Decimal(str(values["kg"])) if "kg" in values else None
    actual.reps = values.get("reps")
    actual.seconds = values.get("seconds")
    row.status = "in_progress"
    row.ended_at = None
    row.revision += 1
    intent.record(db, row.id)
    db.commit()
    return view(db, row)


@router.patch(
    "/workouts/{workoutId}/status",
    response_model=WorkoutRecordView,
    operation_id="finishWorkout",
    dependencies=WRITE,
)
def finish(
    workoutId: UUID,
    body: StatusInput,
    db: DB,
    token: Token = None,
    key: OptionalKey = None,
):
    row, _ = access(db, token, workoutId, write=True)
    intent = Intent.from_payload(
        row.student_id,
        "finishWorkout",
        key,
        {"workoutId": str(row.id), **body.model_dump(mode="json", exclude_unset=True)},
    )
    if intent.recall(db) is not None:
        return view(db, row)
    if row.revision != body.revision:
        raise HTTPException(409, "REVISION_CONFLICT")
    data = view(db, row)
    saved = data["summary"]["savedSets"]
    total = data["summary"]["plannedSets"]
    valid = {
        "completed": saved == total,
        "partial": 0 < saved < total,
        "skipped": saved == 0,
        "in_progress": True,
    }
    if not valid[body.status]:
        raise HTTPException(422, "INVALID_WORKOUT_STATUS")
    if body.performedOn is not None:
        if body.performedOn > today():
            raise HTTPException(422, "FUTURE_WORKOUT_DATE")
        row.performed_on = body.performedOn
    row.status = body.status
    if body.notes is not None:
        row.notes = body.notes
    row.ended_at = None if body.status == "in_progress" else datetime.now(UTC)
    row.revision += 1
    intent.record(db, row.id)
    db.commit()
    return view(db, row)


@router.get(
    "/students/{studentId}/workouts",
    response_model=WorkoutPage,
    operation_id="listWorkouts",
)
def list_workouts(
    studentId: UUID,
    db: DB,
    token: Token = None,
    relationshipId: UUID | None = None,
    exerciseId: UUID | None = None,
    limit: Limit = 20,
    cursor: Cursor = None,
):
    relation = subject(db, token, studentId, relationshipId)
    rows, next_cursor = history_page(db, studentId, limit, cursor, exerciseId)
    summaries = load_summaries(db, [row.id for row in rows])
    return {
        "items": [
            view(
                db,
                row,
                relation is None or relation.id == row.relationship_id,
                summary=summaries[row.id],
            )
            for row in rows
        ],
        "nextCursor": next_cursor,
    }
