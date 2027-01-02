import json
from decimal import Decimal

from fastapi import HTTPException
from fastapi.encoders import jsonable_encoder
from sqlalchemy import func, select

from app.auth import current_account, digest
from app.library.models import FoodVersion
from app.meals.models import IntakeItem, MealLog, NutritionConfirmation
from app.plans.delivery_models import PlanVersion, PlanWindow
from app.plans.nutrition import NUTRIENTS, day_views, serialized
from app.plans.nutrition_models import MealSlot, NutritionDay
from app.student_access import subject


def access(db, token, identifier):
    actor = current_account(db, token, lock=False)
    if actor.must_change_password:
        raise HTTPException(403, "PASSWORD_CHANGE_REQUIRED")
    if actor.role not in ("student", "coach"):
        raise HTTPException(403, "ROLE_FORBIDDEN")
    row = db.get(MealLog, identifier)
    if row is None:
        raise HTTPException(404, "RESOURCE_NOT_FOUND")
    relation = subject(db, token, row.student_id)
    db.refresh(row)
    if row.removed_at is not None:
        raise HTTPException(404, "RESOURCE_NOT_FOUND")
    return row, relation is None or relation.id == row.relationship_id


def record_view(db, row, include_plan=True):
    items = []
    total = {key: Decimal(0) for key in NUTRIENTS}
    for item, food in db.execute(
        select(IntakeItem, FoodVersion)
        .join(FoodVersion, IntakeItem.food_version_id == FoodVersion.id)
        .where(IntakeItem.meal_log_id == row.id)
        .order_by(IntakeItem.ordinal)
    ):
        values = {
            key: getattr(food, column) * item.grams / 100
            for key, column in NUTRIENTS.items()
        }
        for key in NUTRIENTS:
            total[key] += values[key]
        items.append(
            {
                "id": item.id,
                "foodId": food.item_id,
                "foodVersionId": food.id,
                "name": food.name,
                "state": food.state,
                "source": food.source,
                "unit": food.unit,
                "grams": item.grams,
                "per100g": {
                    key: getattr(food, column) for key, column in NUTRIENTS.items()
                },
                "actual": serialized(values),
            }
        )
    return {
        "canDiscuss": include_plan and row.relationship_id is not None,
        "id": row.id,
        "mealSlotId": row.meal_slot_id if include_plan else None,
        "eatenOn": row.eaten_on,
        "name": row.name if include_plan or row.meal_slot_id is None else "饮食记录",
        "status": row.status,
        "revision": row.revision,
        "items": items,
        "actual": total,
    }


def day_view(db, student_id, day, relation=None):
    query = (
        select(NutritionDay)
        .join(PlanWindow, NutritionDay.version_id == PlanWindow.version_id)
        .join(PlanVersion, PlanVersion.id == NutritionDay.version_id)
        .where(
            NutritionDay.student_id == student_id,
            NutritionDay.day == day,
            PlanWindow.effective_days.contains(day),
        )
    )
    if relation is not None:
        query = query.where(PlanVersion.relationship_id == relation.id)
    planned_day = db.scalar(query)
    records = list(
        db.scalars(
            select(MealLog)
            .where(MealLog.student_id == student_id, MealLog.eaten_on == day)
            .order_by(MealLog.created_at, MealLog.id)
        )
    )
    retained = False
    if planned_day is None:
        history = (
            select(NutritionDay)
            .join(MealSlot, MealSlot.nutrition_day_id == NutritionDay.id)
            .join(MealLog, MealLog.meal_slot_id == MealSlot.id)
            .join(PlanVersion, PlanVersion.id == NutritionDay.version_id)
            .where(
                NutritionDay.student_id == student_id,
                NutritionDay.day == day,
                MealLog.removed_at.is_(None),
            )
            .order_by(PlanVersion.published_at.desc())
            .limit(1)
        )
        if relation is not None:
            history = history.where(PlanVersion.relationship_id == relation.id)
        planned_day = db.scalar(history)
        retained = planned_day is not None
    plan = day_views(db, [planned_day])[0] if planned_day else None
    if retained and plan:
        recorded_ids = {row.meal_slot_id for row in records if row.removed_at is None}
        plan["meals"] = [slot for slot in plan["meals"] if slot["id"] in recorded_ids]
    by_slot = {r.meal_slot_id: r for r in records if r.meal_slot_id is not None}
    visible = {
        r.id: record_view(db, r, relation is None or relation.id == r.relationship_id)
        for r in records
        if r.removed_at is None
    }
    planned = []
    ids = set()
    for slot in plan["meals"] if plan else []:
        ids.add(slot["id"])
        record = by_slot.get(slot["id"])
        planned.append(
            {
                "slot": slot,
                "recordId": record.id if record else None,
                "revision": record.revision if record else 0,
                "record": visible.get(record.id) if record else None,
            }
        )
    total = {key: Decimal(0) for key in NUTRIENTS}
    for record in visible.values():
        for key in NUTRIENTS:
            total[key] += record["actual"][key]
    targets = plan["targets"] if plan else None
    missing = [m["slot"]["id"] for m in planned if m["record"] is None]
    result = {
        "day": day,
        "targets": targets,
        "plannedMeals": planned,
        "additionalRecords": [
            visible[r.id]
            for r in records
            if r.id in visible and r.meal_slot_id not in ids
        ],
        "actual": serialized(total) if visible else None,
        "difference": {
            key: float(total[key] - Decimal(str(targets[key]))) for key in NUTRIENTS
        }
        if visible and targets
        else None,
        "missingMealIds": missing,
        "canConfirm": bool(planned) and not missing,
    }
    basis = digest(json.dumps(jsonable_encoder(result), sort_keys=True))
    confirmation = db.get(NutritionConfirmation, (student_id, day))
    return {
        **result,
        "basis": basis,
        "confirmed": bool(
            confirmation and confirmation.basis == basis and result["canConfirm"]
        ),
    }


def actual_totals(db, student_id, from_date, to):
    rows = db.execute(
        select(
            MealLog.eaten_on,
            *(
                func.coalesce(
                    func.sum(getattr(FoodVersion, column) * IntakeItem.grams / 100), 0
                )
                for column in NUTRIENTS.values()
            ),
        )
        .outerjoin(IntakeItem, IntakeItem.meal_log_id == MealLog.id)
        .outerjoin(FoodVersion, IntakeItem.food_version_id == FoodVersion.id)
        .where(
            MealLog.student_id == student_id,
            MealLog.eaten_on >= from_date,
            MealLog.eaten_on <= to,
            MealLog.removed_at.is_(None),
        )
        .group_by(MealLog.eaten_on)
        .order_by(MealLog.eaten_on)
    )
    return {day: dict(zip(NUTRIENTS, values, strict=True)) for day, *values in rows}


def calendar_totals(db, student_id, from_date, to):
    return [
        {"day": day, "total": total}
        for day, total in actual_totals(db, student_id, from_date, to).items()
    ]
