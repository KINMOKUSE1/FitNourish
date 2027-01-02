"""Actual workout counters. Callers authorize records and redact plan counts."""

from sqlalchemy import func, select

from app.workouts.models import SetLog, WorkoutExercise, WorkoutLog


def load_summaries(db, identifiers):
    planned = (
        select(func.sum(WorkoutExercise.expected_sets))
        .where(WorkoutExercise.workout_log_id == WorkoutLog.id)
        .scalar_subquery()
    )
    rows = db.execute(
        select(
            WorkoutLog.id,
            func.coalesce(planned, 0),
            func.count(SetLog.set_no),
            func.coalesce(func.sum(SetLog.kg * SetLog.reps), 0),
            func.coalesce(func.sum(SetLog.reps), 0),
            func.coalesce(func.sum(SetLog.seconds), 0),
        )
        .outerjoin(SetLog, SetLog.workout_log_id == WorkoutLog.id)
        .where(WorkoutLog.id.in_(identifiers))
        .group_by(WorkoutLog.id)
    )
    return {
        identifier: {
            "plannedSets": expected,
            "savedSets": saved,
            "volumeKg": volume,
            "totalReps": reps,
            "totalSeconds": seconds,
        }
        for identifier, expected, saved, volume, reps, seconds in rows
    }
