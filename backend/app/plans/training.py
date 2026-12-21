from decimal import Decimal

from sqlalchemy import select

from app.library.models import ExerciseVersion, LibraryItem
from app.plans.delivery_models import PrescribedSet, WorkoutSlot
from app.plans.schemas import TrainingContent
from app.plans.service import resource_warnings
from app.plans.validation import conflict


def inspect_content(db, draft):
    conflicts = []
    content = TrainingContent.model_validate(draft.content)
    if not content.sessions:
        conflicts.append(conflict("EMPTY_PLAN", "请至少添加一次训练。"))
    if len({s.id for s in content.sessions}) != len(content.sessions):
        conflicts.append(conflict("DUPLICATE_SLOT", "每次训练必须有独立标识。"))
    identifiers = set()
    for index, session in enumerate(content.sessions):
        path = f"content.sessions.{index}"
        if (
            session.day is None
            or draft.starts_on is None
            or draft.ends_on is None
            or not draft.starts_on <= session.day <= draft.ends_on
        ):
            conflicts.append(
                conflict(
                    "INVALID_WORKOUT_DAY",
                    "训练日期须位于计划范围内。",
                    {path + ".day": ["检查日期"]},
                )
            )
        if not session.title or not session.exercises:
            conflicts.append(
                conflict(
                    "INCOMPLETE_WORKOUT",
                    "请填写训练名称并添加动作。",
                    {path: ["训练不完整"]},
                )
            )
        for entry_index, entry in enumerate(session.exercises):
            entry_path = f"{path}.exercises.{entry_index}"
            if entry.exerciseVersionId is None or not entry.sets:
                conflicts.append(
                    conflict(
                        "INCOMPLETE_EXERCISE",
                        "请选择动作并添加目标组。",
                        {entry_path: ["动作或组缺失"]},
                    )
                )
                continue
            identifiers.add(entry.exerciseVersionId)
    versions = {
        v.id: v
        for v in db.scalars(
            select(ExerciseVersion).where(ExerciseVersion.id.in_(identifiers))
        )
    }
    warnings = resource_warnings(
        db, [{"exerciseVersionId": str(identifier)} for identifier in identifiers]
    )
    for warning in warnings:
        conflicts.append(
            conflict(
                warning["code"],
                "草稿引用的动作已停用、更新或不存在，请重新选择。",
                {"exerciseVersionId": [str(warning["versionId"])]},
            )
        )
    for index, session in enumerate(content.sessions):
        for entry_index, entry in enumerate(session.exercises):
            version = versions.get(entry.exerciseVersionId)
            if version is None:
                continue
            for set_index, target in enumerate(entry.sets):
                valid = (
                    (
                        version.measure_kind == "weighted_reps"
                        and target.kg is not None
                        and target.reps is not None
                        and target.seconds is None
                    )
                    or (
                        version.measure_kind == "bodyweight_reps"
                        and target.reps is not None
                        and target.kg is None
                        and target.seconds is None
                    )
                    or (
                        version.measure_kind == "timed"
                        and target.seconds is not None
                        and target.kg is None
                        and target.reps is None
                    )
                )
                if not valid:
                    conflicts.append(
                        conflict(
                            "INVALID_SET_TARGET",
                            "目标组与动作计量类型不符或缺少目标值。",
                            {
                                (
                                    f"content.sessions.{index}.exercises.{entry_index}"
                                    f".sets.{set_index}"
                                ): ["核对目标"]
                            },
                        )
                    )
    resources = []
    for version, item in db.execute(
        select(ExerciseVersion, LibraryItem)
        .join(LibraryItem, ExerciseVersion.item_id == LibraryItem.id)
        .where(ExerciseVersion.id.in_(identifiers))
    ):
        resources.append(
            {
                "versionId": str(version.id),
                "currentRevision": item.revision,
                "enabled": item.enabled,
            }
        )
    return (
        {
            "changes": [
                {"date": s.day.isoformat(), "action": "add", "description": s.title}
                for s in content.sessions
                if s.day
            ]
        },
        conflicts,
        resources,
    )


def materialize(db, row, draft):
    content = TrainingContent.model_validate(draft.content)
    ordinals = {}
    for session in content.sessions:
        ordinals[session.day] = ordinals.get(session.day, 0) + 1
        slot = WorkoutSlot(
            version_id=row.id,
            student_id=row.student_id,
            day=session.day,
            ordinal=ordinals[session.day],
            title=session.title,
        )
        db.add(slot)
        db.flush()
        for order, exercise in enumerate(session.exercises, 1):
            for number, target in enumerate(exercise.sets, 1):
                db.add(
                    PrescribedSet(
                        slot_id=slot.id,
                        exercise_version_id=exercise.exerciseVersionId,
                        exercise_order=order,
                        set_no=number,
                        target_kg=Decimal(str(target.kg))
                        if target.kg is not None
                        else None,
                        target_reps=target.reps,
                        target_seconds=target.seconds,
                        rest_seconds=target.restSeconds,
                    )
                )
