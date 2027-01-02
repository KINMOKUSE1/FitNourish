from sqlalchemy import select

from app.meals.models import MealLog
from app.plans.delivery_models import WorkoutSlot
from app.plans.nutrition_models import MealSlot, NutritionDay
from app.workouts.models import WorkoutLog


def category_started(db, student_id, kind, day):
    if kind == "training":
        query = (
            select(WorkoutLog.id)
            .join(WorkoutSlot, WorkoutLog.slot_id == WorkoutSlot.id)
            .where(WorkoutLog.student_id == student_id, WorkoutSlot.day == day)
        )
    else:
        query = (
            select(MealLog.id)
            .join(MealSlot, MealLog.meal_slot_id == MealSlot.id)
            .join(NutritionDay, MealSlot.nutrition_day_id == NutritionDay.id)
            .where(MealLog.student_id == student_id, NutritionDay.day == day)
        )
    return db.scalar(query.limit(1)) is not None
