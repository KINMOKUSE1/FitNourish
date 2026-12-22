from sqlalchemy import select

from app.meals.models import MealLog
from app.pagination import dated_page


def history_page(db, student_id, limit, cursor):
    query = select(MealLog).where(
        MealLog.student_id == student_id, MealLog.removed_at.is_(None)
    )
    return dated_page(db, query, MealLog, MealLog.eaten_on, limit, cursor)
