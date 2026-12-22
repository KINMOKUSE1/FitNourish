from sqlalchemy import or_, select

from app.plans.delivery_models import PlanVersion, PlanWindow, WorkoutSlot
from app.workouts.models import WorkoutLog


def planned_workouts(db, student_id, start, end, relation):
    query = (
        select(WorkoutSlot)
        .outerjoin(PlanWindow, WorkoutSlot.version_id == PlanWindow.version_id)
        .join(PlanVersion, WorkoutSlot.version_id == PlanVersion.id)
        .where(
            WorkoutSlot.student_id == student_id,
            WorkoutSlot.day >= start,
            WorkoutSlot.day <= end,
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
        query = query.where(PlanVersion.relationship_id == relation.id)
    return list(db.scalars(query))
