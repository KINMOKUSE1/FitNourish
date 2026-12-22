from concurrent.futures import ThreadPoolExecutor
from threading import Barrier
from uuid import uuid4

from fastapi.testclient import TestClient
from test_library import food
from test_nutrition_plans import nutrition_case
from test_plans import confirm, today
from test_profiles import HEADERS, account, connect

from app.main import app


def test_independent_meals_appear_on_calendar_without_inventing_a_plan():
    student, identifier, _ = account()
    admin, _, _ = account("admin")
    resource = admin.post(
        "/api/v1/admin/library/foods",
        json=food(energyKcal=120, proteinG=5, fatG=4, carbohydrateG=16),
    ).json()
    body = {
        "revision": 0,
        "mealSlotId": None,
        "eatenOn": today(),
        "name": "自主午餐",
        "status": "recorded",
        "items": [{"foodVersionId": resource["versionId"], "grams": 150}],
    }
    result = student.put(
        f"/api/v1/meals/{uuid4()}", json=body, headers={"Idempotency-Key": str(uuid4())}
    )
    assert result.status_code == 200, result.text
    calendar = student.get(
        f"/api/v1/students/{identifier}/calendar",
        params={"from": today(), "to": today()},
    ).json()
    assert calendar["items"] == []
    assert calendar["actualNutrition"] == [
        {
            "day": today(),
            "total": {
                "energyKcal": 180,
                "proteinG": 7.5,
                "fatG": 6,
                "carbohydrateG": 24,
            },
        }
    ]


def test_two_devices_cannot_create_two_records_for_one_planned_meal():
    student, identifier, _, day, _ = meal_case()
    planned = day["meals"][0]
    gate = Barrier(2)
    body = {
        "revision": 0,
        "mealSlotId": planned["id"],
        "eatenOn": today(),
        "name": "早餐",
        "status": "recorded",
        "items": [
            {"foodVersionId": planned["items"][0]["foodVersionId"], "grams": 150}
        ],
    }

    def send(_):
        with TestClient(app, headers=HEADERS) as client:
            client.cookies.update(student.cookies)
            gate.wait(timeout=10)
            return client.put(
                f"/api/v1/meals/{uuid4()}",
                json=body,
                headers={"Idempotency-Key": str(uuid4())},
            )

    with ThreadPoolExecutor(2) as pool:
        results = list(pool.map(send, range(2)))
    assert sorted(result.status_code for result in results) == [200, 409]
    summary = student.get(
        f"/api/v1/students/{identifier}/nutrition-days/{today()}"
    ).json()
    assert summary["actual"]["energyKcal"] == 180
    assert summary["additionalRecords"] == []


def test_disabled_plan_food_stays_usable_and_new_coach_only_sees_actuals():
    student, identifier, coach, day, relation = meal_case()
    planned = day["meals"][0]
    food_item = planned["items"][0]
    admin, _, _ = account("admin")
    original = admin.get(
        f"/api/v1/library/foods/{food_item['foodId']}/versions"
    ).json()["items"][0]
    fields = {
        key: original[key]
        for key in (
            "name",
            "category",
            "state",
            "unit",
            "source",
            "energyKcal",
            "proteinG",
            "fatG",
            "carbohydrateG",
            "isDemo",
        )
    }
    assert (
        admin.put(
            f"/api/v1/admin/library/foods/{food_item['foodId']}",
            json={**fields, "revision": 1, "enabled": False, "energyKcal": 999},
        ).status_code
        == 200
    )
    meal_id = str(uuid4())
    path = f"/api/v1/meals/{meal_id}"
    body = {
        "revision": 0,
        "mealSlotId": planned["id"],
        "eatenOn": today(),
        "name": "原教练餐次",
        "status": "recorded",
        "items": [{"foodVersionId": food_item["foodVersionId"], "grams": 150}],
    }
    created = student.put(path, json=body, headers={"Idempotency-Key": str(uuid4())})
    assert created.status_code == 200, created.text
    assert created.json()["actual"]["energyKcal"] == 180
    assert (
        student.post(
            f"/api/v1/relationships/{relation['id']}/end", json={"confirm": True}
        ).status_code
        == 204
    )
    corrected = student.put(
        path,
        json={**body, "revision": 1, "items": [{**body["items"][0], "grams": 100}]},
        headers={"Idempotency-Key": str(uuid4())},
    )
    assert corrected.status_code == 200, corrected.text
    own_day = student.get(
        f"/api/v1/students/{identifier}/nutrition-days/{today()}"
    ).json()
    assert own_day["targets"]["energyKcal"] == 300
    next_coach, _, _ = account("coach")
    connect(next_coach, student)
    assert coach.get(path).status_code == 404
    shared = next_coach.get(path).json()
    assert shared["actual"]["energyKcal"] == 120
    assert shared["mealSlotId"] is None and shared["name"] == "饮食记录"
    summary = next_coach.get(
        f"/api/v1/students/{identifier}/nutrition-days/{today()}"
    ).json()
    assert summary["targets"] is None and summary["plannedMeals"] == []
    assert summary["actual"]["energyKcal"] == 120


def test_missing_not_eaten_extra_confirmation_and_deletion_are_distinct():
    student, identifier, _, day, _ = meal_case()
    planned = day["meals"][0]
    path = f"/api/v1/students/{identifier}/nutrition-days/{today()}"
    confirmation = f"/api/v1/me/nutrition-days/{today()}/confirmation"
    missing = student.get(path).json()
    assert missing["actual"] is None and missing["canConfirm"] is False
    assert (
        student.put(confirmation, json={"basis": missing["basis"]}).status_code == 409
    )
    identifier_meal = str(uuid4())
    body = {
        "revision": 0,
        "mealSlotId": planned["id"],
        "eatenOn": today(),
        "name": "早餐",
        "status": "not_eaten",
        "items": [],
    }
    result = student.put(
        f"/api/v1/meals/{identifier_meal}",
        json=body,
        headers={"Idempotency-Key": str(uuid4())},
    )
    assert result.status_code == 200, result.text
    assert result.json()["actual"]["energyKcal"] == 0
    ready = student.get(path).json()
    assert ready["canConfirm"] is True
    result = student.put(confirmation, json={"basis": ready["basis"]})
    assert result.status_code == 200, result.text
    assert result.json()["confirmed"] is True
    extra_id = str(uuid4())
    extra = {
        "revision": 0,
        "mealSlotId": None,
        "eatenOn": today(),
        "name": "加餐",
        "status": "recorded",
        "items": [
            {"foodVersionId": planned["items"][0]["foodVersionId"], "grams": 100}
        ],
    }
    assert (
        student.put(
            f"/api/v1/meals/{extra_id}",
            json=extra,
            headers={"Idempotency-Key": str(uuid4())},
        ).status_code
        == 200
    )
    changed = student.get(path).json()
    assert changed["actual"]["energyKcal"] == 120
    assert changed["confirmed"] is False and len(changed["additionalRecords"]) == 1
    assert (
        student.delete(
            f"/api/v1/meals/{extra_id}",
            params={"revision": 1},
            headers={"Idempotency-Key": str(uuid4())},
        ).status_code
        == 204
    )
    assert student.get(f"/api/v1/meals/{extra_id}").status_code == 404
    assert (
        student.delete(
            f"/api/v1/meals/{identifier_meal}",
            params={"revision": 1},
            headers={"Idempotency-Key": str(uuid4())},
        ).status_code
        == 204
    )
    cleared = student.get(path).json()
    assert cleared["actual"] is None
    assert cleared["plannedMeals"][0]["recordId"] == identifier_meal
    assert cleared["plannedMeals"][0]["revision"] == 2
    restored = student.put(
        f"/api/v1/meals/{identifier_meal}",
        json={**body, "revision": 2},
        headers={"Idempotency-Key": str(uuid4())},
    )
    assert restored.status_code == 200, restored.text


def meal_case():
    student, identifier, coach, draft, relation = nutrition_case()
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
    version = confirm(coach, draft).json()
    return student, identifier, coach, version["days"][0], relation


def test_planned_meal_records_actual_150g_then_corrects_to_100g_without_double_count():
    student, identifier, _, day, _ = meal_case()
    planned = day["meals"][0]
    identifier_meal = str(uuid4())
    body = {
        "revision": 0,
        "mealSlotId": planned["id"],
        "eatenOn": today(),
        "name": "早餐",
        "status": "recorded",
        "items": [
            {"foodVersionId": planned["items"][0]["foodVersionId"], "grams": 150}
        ],
    }
    path = f"/api/v1/meals/{identifier_meal}"
    key = {"Idempotency-Key": str(uuid4())}
    recorded = student.put(path, json=body, headers=key)
    assert recorded.status_code == 200, recorded.text
    assert recorded.json()["actual"] == {
        "energyKcal": 180,
        "proteinG": 7.5,
        "fatG": 6,
        "carbohydrateG": 24,
    }
    assert student.put(path, json=body, headers=key).json()["revision"] == 1
    body = {**body, "revision": 1, "items": [{**body["items"][0], "grams": 100}]}
    corrected = student.put(path, json=body, headers={"Idempotency-Key": str(uuid4())})
    assert corrected.status_code == 200, corrected.text
    assert corrected.json()["actual"]["energyKcal"] == 120
    summary = student.get(f"/api/v1/students/{identifier}/nutrition-days/{today()}")
    assert summary.status_code == 200, summary.text
    assert summary.json()["actual"]["energyKcal"] == 120
    assert summary.json()["plannedMeals"][0]["recordId"] == identifier_meal
    calendar = student.get(
        f"/api/v1/students/{identifier}/calendar",
        params={"from": today(), "to": today()},
    ).json()
    nutrition = next(item for item in calendar["items"] if item["kind"] == "nutrition")
    assert nutrition["actual"]["total"]["energyKcal"] == 120
