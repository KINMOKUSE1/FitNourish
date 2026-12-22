from datetime import date
from zoneinfo import ZoneInfo

from fastapi.encoders import jsonable_encoder
from sqlalchemy import select

from app.ai.inputs import scrub
from app.metrics.models import Goal
from app.profiles.models import StudentProfile
from app.progress.report import progress_view


def stage_input(db, student_id, days, relation):
    progress = progress_view(db, student_id, days, relation)
    period = progress["period"]
    goals = db.scalars(
        select(Goal)
        .where(
            Goal.student_id == student_id,
            Goal.starts_on <= date.fromisoformat(period["end"]),
        )
        .order_by(Goal.starts_on, Goal.created_at, Goal.id)
    )
    stages = [
        {
            "primaryGoal": row.primary_goal,
            "startsOn": row.starts_on,
            "deadline": row.deadline,
            "baselineKg": row.baseline_kg,
            "targetWeightKg": row.target_kg,
            "endedAt": row.ended_at,
        }
        for row in goals
        if row.ended_at is None
        or row.ended_at.astimezone(ZoneInfo("Asia/Shanghai")).date()
        >= date.fromisoformat(period["start"])
    ]
    training_missing = [
        d["day"] for d in progress["training"]["daily"] if d["actual"]["savedSets"] == 0
    ]
    nutrition_missing = [
        d["day"] for d in progress["nutrition"]["daily"] if d["actual"] is None
    ]
    profile = db.get(StudentProfile, student_id)
    return scrub(
        jsonable_encoder(
            {
                "progress": progress,
                "goals": stages,
                "samples": {
                    "includesToday": True,
                    "trainingDaysWithValidSets": days - len(training_missing),
                    "nutritionDaysWithActual": days - len(nutrition_missing),
                    "completeNutritionDays": sum(
                        d["completeness"] == "complete"
                        for d in progress["nutrition"]["daily"]
                    ),
                },
                "missing": {
                    "trainingDaysWithoutValidSets": training_missing,
                    "nutritionDaysWithoutActual": nutrition_missing,
                    "goalUnavailable": not stages,
                    "note": (
                        "无有效记录不等于未训练或未进食。无计划不计完成率；"
                        "未确认齐全不计营养达标率。今天单列，不纳入历史比率。"
                    ),
                },
            }
        ),
        profile.display_name if profile else None,
    )
