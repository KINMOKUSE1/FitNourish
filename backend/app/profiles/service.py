"""Profile reads; caller guards student access in the same transaction."""

from sqlalchemy import select

from app.metrics.models import Goal
from app.profiles.models import Measurement, StudentProfile
from app.profiles.preparation import preparation
from app.profiles.schemas import ProfileView

MEASURES = {
    "weightKg": "weight_kg",
    "bodyFatPercent": "body_fat_percent",
    "waistCm": "waist_cm",
    "hipCm": "hip_cm",
    "chestCm": "chest_cm",
}
BASIC_COLUMNS = {
    "displayName": "display_name",
    "birthDate": "birth_date",
    "sex": "sex",
    "heightCm": "height_cm",
}
GOAL_COLUMNS = {
    "primaryGoal": "primary_goal",
    "targetWeightKg": "target_weight_kg",
    "deadline": "goal_deadline",
    "otherGoals": "other_goals",
}


def latest_measurements(db, student_id):
    rows = db.scalars(
        select(Measurement)
        .where(Measurement.student_id == student_id)
        .order_by(
            Measurement.measured_at.desc(),
            Measurement.updated_at.desc(),
            Measurement.created_at.desc(),
            Measurement.id.desc(),
        )
    )
    latest = {}
    for row in rows:
        latest.setdefault(row.metric, row)
    return latest


def profile_view(db, student_id):
    profile = db.get(StudentProfile, student_id)
    latest = latest_measurements(db, student_id)
    basic = {
        key: getattr(profile, column) if profile else None
        for key, column in BASIC_COLUMNS.items()
    }
    basic.update(
        {
            key: latest[metric].value if metric in latest else None
            for key, metric in MEASURES.items()
        }
    )
    data = {
        "currentGoalId": db.scalar(
            select(Goal.id).where(
                Goal.student_id == student_id, Goal.ended_at.is_(None)
            )
        ),
        "studentId": student_id,
        "revision": profile.revision if profile else 0,
        "resumeStep": profile.resume_step if profile else "basic",
        "basic": basic,
        "goal": {
            key: getattr(profile, column) if profile else None
            for key, column in GOAL_COLUMNS.items()
        },
        "training": profile.training if profile else {},
        "diet": profile.diet if profile else {},
        "health": profile.limitations if profile else {},
        "latestMeasurements": {
            metric: {
                "id": row.id,
                "value": row.value,
                "measuredAt": row.measured_at,
            }
            for metric, row in latest.items()
        },
    }
    return ProfileView.model_validate({**data, **preparation(data)})
