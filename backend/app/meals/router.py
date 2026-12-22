from datetime import UTC, date, datetime
from decimal import Decimal
from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Header, HTTPException, Query, Security
from sqlalchemy import delete, select

from app.auth import DB, WRITE, error_responses, session_cookie
from app.business_time import today
from app.idempotency import Intent
from app.library.models import FoodVersion, LibraryItem
from app.meals.history import history_page
from app.meals.models import IntakeItem, MealLog, NutritionConfirmation
from app.meals.schemas import (
    ConfirmationInput,
    MealInput,
    MealRecordPage,
    MealRecordView,
    NutritionRecordingDay,
)
from app.meals.service import access, day_view, record_view
from app.pagination import Cursor, Limit
from app.plans.delivery_models import PlanVersion, PlanWindow
from app.plans.nutrition_models import MealItem, MealSlot, NutritionDay
from app.relations.models import Relationship
from app.student_access import require_role, subject

router = APIRouter(prefix="/api/v1", responses=error_responses(401, 403, 404, 409, 422))
Token = Annotated[str | None, Security(session_cookie)]
Key = Annotated[str, Header(alias="Idempotency-Key", min_length=1, max_length=200)]


@router.get(
    "/students/{studentId}/meals",
    response_model=MealRecordPage,
    operation_id="listMeals",
)
def meal_history(
    studentId: UUID,
    db: DB,
    token: Token = None,
    relationshipId: UUID | None = None,
    limit: Limit = 20,
    cursor: Cursor = None,
):
    relation = subject(db, token, studentId, relationshipId)
    rows, next_cursor = history_page(db, studentId, limit, cursor)
    return {
        "items": [
            record_view(db, row, relation is None or relation.id == row.relationship_id)
            for row in rows
        ],
        "nextCursor": next_cursor,
    }


@router.put(
    "/meals/{mealId}",
    response_model=MealRecordView,
    operation_id="saveMeal",
    dependencies=WRITE,
)
def save(mealId: UUID, body: MealInput, db: DB, key: Key, token: Token = None):
    actor = require_role(db, token)
    row = db.get(MealLog, mealId)
    if row is not None and row.student_id != actor.id:
        raise HTTPException(404, "RESOURCE_NOT_FOUND")
    intent = Intent.from_payload(
        actor.id,
        "saveMeal",
        key,
        {"mealId": str(mealId), **body.model_dump(mode="json")},
    )
    if intent.recall(db) is not None:
        if row is None or row.removed_at is not None:
            raise HTTPException(409, "RESOURCE_ARCHIVED")
        return record_view(db, row)
    if (row.revision if row else 0) != body.revision:
        raise HTTPException(409, "REVISION_CONFLICT")
    if body.eatenOn > today():
        raise HTTPException(422, "FUTURE_MEAL_DATE")
    if body.status == "not_eaten":
        if body.mealSlotId is None or body.items:
            raise HTTPException(422, "INVALID_MEAL_STATUS")
    elif not body.items:
        raise HTTPException(422, "INVALID_MEAL_STATUS")
    if row is not None and row.meal_slot_id != body.mealSlotId:
        raise HTTPException(409, "IMMUTABLE_MEAL_SOURCE")
    allowed = set(
        db.scalars(
            select(IntakeItem.food_version_id).where(IntakeItem.meal_log_id == mealId)
        )
    )
    relationship = None
    if body.mealSlotId is not None:
        slot = db.get(MealSlot, body.mealSlotId)
        day = db.get(NutritionDay, slot.nutrition_day_id) if slot else None
        if slot is None or day is None or day.student_id != actor.id:
            raise HTTPException(404, "RESOURCE_NOT_FOUND")
        if day.day != body.eatenOn:
            raise HTTPException(422, "INVALID_MEAL_DAY")
        version = db.get(PlanVersion, day.version_id)
        assert version is not None
        relationship = version.relationship_id
        if row is None:
            existing = db.scalar(
                select(MealLog.id).where(MealLog.meal_slot_id == slot.id)
            )
            if existing is not None:
                raise HTTPException(409, "MEAL_ALREADY_EXISTS")
            relation = db.get(Relationship, relationship)
            window = db.get(PlanWindow, version.id)
            if (
                relation is None
                or relation.ended_at is not None
                or window is None
                or not window.effective_days.contains(day.day)
            ):
                raise HTTPException(409, "MEAL_UNAVAILABLE")
        allowed.update(
            db.scalars(
                select(MealItem.food_version_id).where(MealItem.meal_slot_id == slot.id)
            )
        )
    elif row is None:
        relation = db.scalar(
            select(Relationship).where(
                Relationship.student_id == actor.id, Relationship.ended_at.is_(None)
            )
        )
        relationship = relation.id if relation else None
    for entry in body.items:
        food = db.get(FoodVersion, entry.foodVersionId)
        item = db.get(LibraryItem, food.item_id) if food else None
        if food is None or item is None:
            raise HTTPException(422, "RESOURCE_NOT_FOUND")
        if entry.foodVersionId not in allowed and (
            not item.enabled or food.number != item.revision
        ):
            raise HTTPException(409, "RESOURCE_CHANGED")
    previous_day = row.eaten_on if row else body.eatenOn
    if row is None:
        row = MealLog(
            id=mealId,
            student_id=actor.id,
            relationship_id=relationship,
            meal_slot_id=body.mealSlotId,
            eaten_on=body.eatenOn,
            name=body.name,
            status=body.status,
            revision=1,
        )
        db.add(row)
        db.flush()
    else:
        row.eaten_on = body.eatenOn
        row.name = body.name
        row.status = body.status
        row.removed_at = None
        row.revision += 1
    db.execute(delete(IntakeItem).where(IntakeItem.meal_log_id == row.id))
    for order, entry in enumerate(body.items, 1):
        db.add(
            IntakeItem(
                meal_log_id=row.id,
                ordinal=order,
                food_version_id=entry.foodVersionId,
                grams=Decimal(str(entry.grams)),
            )
        )
    db.execute(
        delete(NutritionConfirmation).where(
            NutritionConfirmation.student_id == actor.id,
            NutritionConfirmation.day.in_({previous_day, body.eatenOn}),
        )
    )
    intent.record(db, row.id)
    db.commit()
    return record_view(db, row)


@router.delete(
    "/meals/{mealId}", status_code=204, operation_id="deleteMeal", dependencies=WRITE
)
def delete_meal(
    mealId: UUID,
    revision: Annotated[int, Query(ge=1)],
    db: DB,
    key: Key,
    token: Token = None,
):
    actor = require_role(db, token)
    row = db.get(MealLog, mealId)
    if row is None or row.student_id != actor.id:
        raise HTTPException(404, "RESOURCE_NOT_FOUND")
    intent = Intent.from_payload(
        actor.id, "deleteMeal", key, {"mealId": str(mealId), "revision": revision}
    )
    if intent.recall(db) is not None or row.removed_at is not None:
        return
    if row.revision != revision:
        raise HTTPException(409, "REVISION_CONFLICT")
    row.removed_at = datetime.now(UTC)
    row.revision += 1
    db.execute(delete(IntakeItem).where(IntakeItem.meal_log_id == mealId))
    db.execute(
        delete(NutritionConfirmation).where(
            NutritionConfirmation.student_id == actor.id,
            NutritionConfirmation.day == row.eaten_on,
        )
    )
    intent.record(db, row.id)
    db.commit()


@router.put(
    "/me/nutrition-days/{day}/confirmation",
    response_model=NutritionRecordingDay,
    operation_id="confirmNutritionDay",
    dependencies=WRITE,
)
def confirm_day(day: date, body: ConfirmationInput, db: DB, token: Token = None):
    actor = require_role(db, token)
    result = day_view(db, actor.id, day)
    if not result["canConfirm"]:
        raise HTTPException(409, "DAY_INCOMPLETE")
    if result["basis"] != body.basis:
        raise HTTPException(409, "DAY_CHANGED")
    row = db.get(NutritionConfirmation, (actor.id, day))
    if row is None:
        db.add(NutritionConfirmation(student_id=actor.id, day=day, basis=body.basis))
    elif row.basis != body.basis:
        row.basis = body.basis
        row.confirmed_at = datetime.now(UTC)
    db.commit()
    return day_view(db, actor.id, day)


@router.get("/meals/{mealId}", response_model=MealRecordView, operation_id="getMeal")
def get_meal(mealId: UUID, db: DB, token: Token = None):
    row, include_plan = access(db, token, mealId)
    return record_view(db, row, include_plan)


@router.get(
    "/students/{studentId}/nutrition-days/{day}",
    response_model=NutritionRecordingDay,
    operation_id="getNutritionRecordingDay",
)
def get_day(
    studentId: UUID,
    day: date,
    db: DB,
    token: Token = None,
    relationshipId: UUID | None = None,
):
    relation = subject(db, token, studentId, relationshipId)
    return day_view(db, studentId, day, relation)
