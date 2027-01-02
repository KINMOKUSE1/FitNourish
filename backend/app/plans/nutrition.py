from decimal import Decimal

from sqlalchemy import select

from app.library.models import FoodVersion, LibraryItem
from app.plans.nutrition_models import MealItem, MealSlot, NutritionDay
from app.plans.schemas import NutritionContent
from app.plans.service import resource_warnings
from app.plans.validation import conflict

NUTRIENTS = {
    "energyKcal": "energy_kcal",
    "proteinG": "protein_g",
    "fatG": "fat_g",
    "carbohydrateG": "carbohydrate_g",
}


def materialize(db, version, draft):
    for day in NutritionContent.model_validate(draft.content).days:
        row = NutritionDay(
            version_id=version.id,
            student_id=version.student_id,
            day=day.day,
            **{
                column: Decimal(str(getattr(day.targets, key)))
                for key, column in NUTRIENTS.items()
            },
        )
        db.add(row)
        db.flush()
        for ordinal, meal in enumerate(day.meals, 1):
            slot = MealSlot(nutrition_day_id=row.id, name=meal.name, ordinal=ordinal)
            db.add(slot)
            db.flush()
            for number, item in enumerate(meal.items, 1):
                db.add(
                    MealItem(
                        meal_slot_id=slot.id,
                        ordinal=number,
                        food_version_id=item.foodVersionId,
                        grams=Decimal(str(item.grams)),
                    )
                )


def day_views(db, days):
    result = {
        day.id: {
            "id": day.id,
            "day": day.day,
            "targets": {
                key: float(getattr(day, column)) for key, column in NUTRIENTS.items()
            },
            "meals": [],
        }
        for day in days
    }
    meals = {}
    meal_days = {}
    meal_totals = {}
    day_totals = {day.id: {key: Decimal(0) for key in NUTRIENTS} for day in days}
    for meal in db.scalars(
        select(MealSlot)
        .where(MealSlot.nutrition_day_id.in_(result))
        .order_by(MealSlot.nutrition_day_id, MealSlot.ordinal)
    ):
        data = {"id": meal.id, "ordinal": meal.ordinal, "name": meal.name, "items": []}
        meals[meal.id] = data
        meal_days[meal.id] = meal.nutrition_day_id
        meal_totals[meal.id] = {key: Decimal(0) for key in NUTRIENTS}
        result[meal.nutrition_day_id]["meals"].append(data)
    for item, food in db.execute(
        select(MealItem, FoodVersion)
        .join(FoodVersion, MealItem.food_version_id == FoodVersion.id)
        .where(MealItem.meal_slot_id.in_(meals))
        .order_by(MealItem.meal_slot_id, MealItem.ordinal)
    ):
        values = {
            key: getattr(food, column) * item.grams / 100
            for key, column in NUTRIENTS.items()
        }
        for key in NUTRIENTS:
            meal_totals[item.meal_slot_id][key] += values[key]
            day_totals[meal_days[item.meal_slot_id]][key] += values[key]
        meals[item.meal_slot_id]["items"].append(
            {
                "id": item.id,
                "foodId": food.item_id,
                "foodVersionId": food.id,
                "name": food.name,
                "state": food.state,
                "source": food.source,
                "unit": food.unit,
                "per100g": {
                    key: float(getattr(food, column))
                    for key, column in NUTRIENTS.items()
                },
                "grams": float(item.grams),
                "planned": serialized(values),
            }
        )
    for identifier, meal in meals.items():
        meal["planned"] = serialized(meal_totals[identifier])
    for identifier, day in result.items():
        day["planned"] = serialized(day_totals[identifier])
    return list(result.values())


def totals(items, versions):
    values = {key: Decimal(0) for key in NUTRIENTS}
    if not items:
        return None
    for item in items:
        version = versions.get(item.foodVersionId)
        if version is None or item.grams is None:
            return None
        for key, column in NUTRIENTS.items():
            values[key] += getattr(version, column) * Decimal(str(item.grams)) / 100
    return values


def serialized(values):
    return (
        {key: float(value) for key, value in values.items()}
        if values is not None
        else None
    )


def inspect_content(db, draft):
    content = NutritionContent.model_validate(draft.content)
    entries = [
        item for day in content.days for meal in day.meals for item in meal.items
    ]
    identifiers = {
        item.foodVersionId for item in entries if item.foodVersionId is not None
    }
    rows = list(
        db.execute(
            select(FoodVersion, LibraryItem)
            .join(LibraryItem, FoodVersion.item_id == LibraryItem.id)
            .where(FoodVersion.id.in_(identifiers))
        )
    )
    versions = {version.id: version for version, _ in rows}
    conflicts = []
    if not content.days:
        conflicts.append(conflict("EMPTY_PLAN", "请至少添加一天营养安排。"))
    if len({day.day for day in content.days}) != len(content.days):
        conflicts.append(
            conflict("DUPLICATE_NUTRITION_DAY", "同一天只能有一份营养安排。")
        )
    for warning in resource_warnings(
        db, [item.model_dump(mode="json") for item in entries], "food"
    ):
        conflicts.append(
            conflict(
                warning["code"],
                "草稿引用的食物已停用、更新或不存在，请重新选择。",
                {"foodVersionId": [str(warning["versionId"])]},
            )
        )
    summaries = []
    for index, day in enumerate(content.days):
        path = f"content.days.{index}"
        if (
            day.day is None
            or draft.starts_on is None
            or draft.ends_on is None
            or not draft.starts_on <= day.day <= draft.ends_on
        ):
            conflicts.append(
                conflict(
                    "INVALID_NUTRITION_DAY",
                    "餐次日期须位于计划范围内。",
                    {path + ".day": ["检查日期"]},
                )
            )
        target = day.targets.model_dump()
        missing = {
            f"{path}.targets.{key}": ["每日目标缺失"]
            for key, value in target.items()
            if value is None
        }
        if missing:
            conflicts.append(
                conflict(
                    "INCOMPLETE_NUTRITION_TARGETS",
                    "请填写每日能量及三大营养素目标。",
                    missing,
                )
            )
        if not day.meals:
            conflicts.append(
                conflict(
                    "EMPTY_MEALS", "请至少安排一餐。", {path + ".meals": ["缺少餐次"]}
                )
            )
        meals = []
        for meal_index, meal in enumerate(day.meals):
            if (
                not meal.name
                or not meal.items
                or any(
                    item.foodVersionId is None or item.grams is None
                    for item in meal.items
                )
            ):
                conflicts.append(
                    conflict(
                        "INCOMPLETE_MEAL",
                        "请填写餐名、选择食物及正克数。",
                        {f"{path}.meals.{meal_index}": ["餐次不完整"]},
                    )
                )
            meals.append(
                {
                    "id": meal.id,
                    "name": meal.name,
                    "planned": serialized(totals(meal.items, versions)),
                }
            )
        combined = totals([item for meal in day.meals for item in meal.items], versions)
        if any(not meal.items for meal in day.meals):
            combined = None
        summaries.append(
            {
                "day": day.day,
                "targets": target,
                "planned": serialized(combined),
                "difference": {
                    key: float(combined[key] - Decimal(str(value)))
                    if combined is not None and value is not None
                    else None
                    for key, value in target.items()
                },
                "meals": meals,
            }
        )
    details = {
        "changes": [
            {
                "date": day.day,
                "action": "add",
                "description": f"营养安排 · {len(day.meals)} 餐",
            }
            for day in content.days
            if day.day
        ],
        "nutritionSummary": summaries,
    }
    resources = [
        {
            "versionId": str(version.id),
            "currentRevision": item.revision,
            "enabled": item.enabled,
        }
        for version, item in rows
    ]
    return details, conflicts, resources
