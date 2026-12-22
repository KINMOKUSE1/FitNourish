from sqlalchemy import select

from app.library.models import ExerciseVersion
from app.pagination import dated_page
from app.workouts.models import WorkoutExercise, WorkoutLog


def history_page(db, student_id, limit, cursor, exercise_id=None):
    statement = select(WorkoutLog).where(
        WorkoutLog.student_id == student_id, WorkoutLog.removed_at.is_(None)
    )
    if exercise_id is not None:
        statement = statement.where(
            select(WorkoutExercise.workout_log_id)
            .join(
                ExerciseVersion,
                WorkoutExercise.exercise_version_id == ExerciseVersion.id,
            )
            .where(
                WorkoutExercise.workout_log_id == WorkoutLog.id,
                ExerciseVersion.item_id == exercise_id,
            )
            .exists()
        )
    return dated_page(db, statement, WorkoutLog, WorkoutLog.performed_on, limit, cursor)
