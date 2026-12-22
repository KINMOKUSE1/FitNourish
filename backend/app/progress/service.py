from collections import defaultdict
from datetime import timedelta
from decimal import ROUND_HALF_UP, Decimal

from sqlalchemy import and_, select

from app.library.models import ExerciseVersion
from app.plans.schedule import planned_workouts
from app.workouts.models import SetLog, WorkoutExercise, WorkoutLog


def percentage(numerator, denominator):
    if not denominator:
        return None
    return float(
        (Decimal(numerator) * 100 / denominator).quantize(
            Decimal("0.1"), rounding=ROUND_HALF_UP
        )
    )


def plan_statistics(slots, records, today):
    counts = {
        "scheduled": len(slots),
        "completed": 0,
        "partial": 0,
        "skipped": 0,
        "missed": 0,
        "unfinished": 0,
    }
    by_day = defaultdict(list)
    for slot in slots:
        record = records.get(slot.id)
        state = (
            record.status
            if record is not None
            else "missed"
            if slot.day < today
            else "in_progress"
        )
        state = "unfinished" if state == "in_progress" else state
        counts[state] += 1
        by_day[slot.day].append(state)
    streak = 0
    for day in sorted(by_day, reverse=True):
        if any(state != "completed" for state in by_day[day]):
            break
        streak += 1
    return {
        **counts,
        "completionRate": percentage(counts["completed"], len(slots)),
        "streak": streak,
    }


def actual_statistics(rows):
    volume = Decimal(0)
    weighted = bodyweight = seconds = 0
    for _, _, kind, kg, reps, duration in rows:
        if kind == "weighted_reps":
            volume += kg * reps
            weighted += reps
        elif kind == "bodyweight_reps":
            bodyweight += reps
        else:
            seconds += duration
    return {
        "workoutCount": len({row[0] for row in rows}),
        "activeDays": len({row[1] for row in rows}),
        "savedSets": len(rows),
        "volumeKg": volume,
        "weightedReps": weighted,
        "bodyweightReps": bodyweight,
        "timedSeconds": seconds,
    }


def training_progress(db, student_id, start, today, relation):
    slots = planned_workouts(db, student_id, start, today, relation)
    records = {
        row.slot_id: row
        for row in db.scalars(
            select(WorkoutLog).where(
                WorkoutLog.slot_id.in_([slot.id for slot in slots]),
                WorkoutLog.removed_at.is_(None),
            )
        )
    }
    actual = list(
        db.execute(
            select(
                WorkoutLog.id,
                WorkoutLog.performed_on,
                ExerciseVersion.measure_kind,
                SetLog.kg,
                SetLog.reps,
                SetLog.seconds,
            )
            .join(SetLog, SetLog.workout_log_id == WorkoutLog.id)
            .join(
                WorkoutExercise,
                and_(
                    WorkoutExercise.workout_log_id == SetLog.workout_log_id,
                    WorkoutExercise.ordinal == SetLog.exercise_order,
                ),
            )
            .join(
                ExerciseVersion,
                WorkoutExercise.exercise_version_id == ExerciseVersion.id,
            )
            .where(
                WorkoutLog.student_id == student_id,
                WorkoutLog.removed_at.is_(None),
                WorkoutLog.performed_on >= start,
                WorkoutLog.performed_on <= today,
            )
        )
    )

    def summary(selected_slots, selected_rows):
        return {
            "plan": plan_statistics(selected_slots, records, today),
            "actual": actual_statistics(selected_rows),
        }

    return {
        "ended": summary(
            [slot for slot in slots if slot.day < today],
            [row for row in actual if row[1] < today],
        ),
        "today": summary(
            [slot for slot in slots if slot.day == today],
            [row for row in actual if row[1] == today],
        ),
        "daily": [
            {
                "day": day,
                **summary(
                    [slot for slot in slots if slot.day == day],
                    [row for row in actual if row[1] == day],
                ),
            }
            for day in (
                start + timedelta(days=offset)
                for offset in range((today - start).days + 1)
            )
        ],
    }
