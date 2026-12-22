from datetime import timedelta
from decimal import Decimal

from app.meals.service import actual_totals, day_view
from app.plans.nutrition import NUTRIENTS
from app.progress.service import percentage


def day_statistics(db, student_id, day, relation, totals):
    result = day_view(db, student_id, day, relation)
    has_plan = result["targets"] is not None
    actual = totals.get(day)
    if not has_plan:
        completeness = "no_plan"
    elif result["confirmed"]:
        completeness = "complete"
    elif actual is None:
        completeness = "missing"
    elif result["canConfirm"]:
        completeness = "unconfirmed"
    else:
        completeness = "partial"
    nutrients = {}
    for key in NUTRIENTS:
        target = Decimal(str(result["targets"][key])) if has_plan else None
        value = actual[key] if actual is not None else None
        ratio: float | None = None
        in_range: bool | None = None
        if (
            completeness == "complete"
            and target is not None
            and target > 0
            and value is not None
        ):
            ratio = float(value * 100 / target)
            in_range = target * Decimal("0.9") <= value <= target * Decimal("1.1")
        nutrients[key] = {
            "target": target,
            "actual": value,
            "difference": value - target
            if value is not None and target is not None
            else None,
            "ratioPercent": ratio,
            "inRange": in_range,
        }
    return {
        "day": day,
        "hasPlan": has_plan,
        "completeness": completeness,
        "missingMeals": len(result["missingMealIds"]),
        "targets": result["targets"],
        "actual": actual,
        "nutrients": nutrients,
    }


def nutrition_progress(db, student_id, start, today, relation):
    totals = actual_totals(db, student_id, start, today)
    daily = [
        day_statistics(db, student_id, start + timedelta(days=offset), relation, totals)
        for offset in range((today - start).days + 1)
    ]
    ended = [row for row in daily if row["day"] < today and row["hasPlan"]]
    complete = sum(row["completeness"] == "complete" for row in ended)
    nutrients = {}
    for key in NUTRIENTS:
        eligible = [
            row["nutrients"][key]
            for row in ended
            if row["nutrients"][key]["inRange"] is not None
        ]
        in_range = sum(row["inRange"] for row in eligible)
        nutrients[key] = {
            "inRangeDays": in_range,
            "eligibleDays": len(eligible),
            "rate": percentage(in_range, len(eligible)),
            "zeroTargetDays": sum(row["targets"][key] == 0 for row in ended),
        }
    return {
        "ended": {
            "recordCompleteness": {
                "completeDays": complete,
                "scheduledDays": len(ended),
                "rate": percentage(complete, len(ended)),
                "missingDays": sum(row["completeness"] == "missing" for row in ended),
                "partialDays": sum(row["completeness"] == "partial" for row in ended),
                "unconfirmedDays": sum(
                    row["completeness"] == "unconfirmed" for row in ended
                ),
            },
            "nutrients": nutrients,
        },
        "today": daily[-1],
        "daily": daily,
    }
