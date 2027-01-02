from datetime import date, timedelta
from uuid import uuid4

from test_library import food
from test_nutrition_plans import nutrition_case
from test_plan_lifecycle import edit_draft
from test_plans import confirm, today
from test_profiles import account


def test_confirmed_samples_include_boundaries_skip_zero_and_recount_delete(
    business_clock,
):
    student, identifier, coach, draft, _ = nutrition_case()
    assert (
        student.patch(
            "/api/v1/me/profile",
            json={
                "revision": 1,
                "diet": {"dietType": "普通饮食", "mealsPerDay": 3, "allergies": "none"},
            },
        ).status_code
        == 200
    )
    admin, _, _ = account("admin")
    item = admin.post(
        "/api/v1/admin/library/foods",
        json=food(energyKcal=100, proteinG=10, fatG=10, carbohydrateG=10),
    ).json()
    current = date.fromisoformat(today())
    dates = [current - timedelta(days=3), current - timedelta(days=2), current]
    business_clock.current_day = dates[0]
    draft = edit_draft(
        coach,
        draft,
        startsOn=dates[0].isoformat(),
        endsOn=current.isoformat(),
        content={
            "days": [
                {
                    "day": day.isoformat(),
                    "targets": {
                        "energyKcal": 200 if index < 2 else 0,
                        "proteinG": 20 if index < 2 else 0,
                        "fatG": 20 if index < 2 else 0,
                        "carbohydrateG": 20 if index < 2 else 0,
                    },
                    "meals": [
                        {
                            "name": "早餐",
                            "items": [
                                {"foodVersionId": item["versionId"], "grams": 200}
                            ],
                        }
                    ],
                }
                for index, day in enumerate(dates)
            ]
        },
    )
    version = confirm(coach, draft).json()
    business_clock.current_day = current
    records = []

    def record(index, grams, *, confirmed=True):
        day = version["days"][index]
        identifier_meal = str(uuid4())
        result = student.put(
            f"/api/v1/meals/{identifier_meal}",
            json={
                "revision": 0,
                "mealSlotId": day["meals"][0]["id"],
                "eatenOn": day["day"],
                "name": "早餐",
                "status": "recorded",
                "items": [{"foodVersionId": item["versionId"], "grams": grams}],
            },
            headers={"Idempotency-Key": str(uuid4())},
        )
        assert result.status_code == 200, result.text
        records.append(result.json())
        if not confirmed:
            return
        basis = student.get(
            f"/api/v1/students/{identifier}/nutrition-days/{day['day']}"
        ).json()["basis"]
        assert (
            student.put(
                f"/api/v1/me/nutrition-days/{day['day']}/confirmation",
                json={"basis": basis},
            ).status_code
            == 200
        )

    path = f"/api/v1/students/{identifier}/progress"
    record(0, 180, confirmed=False)
    pending = student.get(path).json()["nutrition"]["ended"]
    assert pending["recordCompleteness"]["unconfirmedDays"] == 1
    assert pending["nutrients"]["energyKcal"]["eligibleDays"] == 0
    day = dates[0].isoformat()
    basis = student.get(f"/api/v1/students/{identifier}/nutrition-days/{day}").json()[
        "basis"
    ]
    assert (
        student.put(
            f"/api/v1/me/nutrition-days/{day}/confirmation", json={"basis": basis}
        ).status_code
        == 200
    )
    report = student.get(path).json()["nutrition"]
    assert report["ended"]["recordCompleteness"]["completeDays"] == 1
    assert report["ended"]["recordCompleteness"]["scheduledDays"] == 2
    assert report["ended"]["nutrients"]["energyKcal"] == {
        "inRangeDays": 1,
        "eligibleDays": 1,
        "rate": 100,
        "zeroTargetDays": 0,
    }
    record(1, 220)
    record(2, 100)
    report = student.get(path).json()["nutrition"]
    assert report["ended"]["nutrients"]["energyKcal"]["inRangeDays"] == 2
    assert report["ended"]["nutrients"]["energyKcal"]["eligibleDays"] == 2
    assert report["today"]["nutrients"]["energyKcal"]["inRange"] is None
    assert report["today"]["nutrients"]["energyKcal"]["ratioPercent"] is None
    assert (
        student.delete(
            f"/api/v1/meals/{records[0]['id']}",
            params={"revision": 1},
            headers={"Idempotency-Key": str(uuid4())},
        ).status_code
        == 204
    )
    report = student.get(path).json()["nutrition"]
    assert report["ended"]["recordCompleteness"]["completeDays"] == 1
    assert report["ended"]["nutrients"]["energyKcal"]["eligibleDays"] == 1
    first = next(day for day in report["daily"] if day["day"] == dates[0].isoformat())
    assert first["actual"] is None and first["completeness"] == "missing"
    business_clock.current_day = current + timedelta(days=1)
    ended = student.get(path).json()["nutrition"]["ended"]
    assert ended["recordCompleteness"]["scheduledDays"] == 3
    assert ended["recordCompleteness"]["completeDays"] == 2
    assert ended["nutrients"]["energyKcal"] == {
        "inRangeDays": 1,
        "eligibleDays": 1,
        "rate": 100,
        "zeroTargetDays": 1,
    }
