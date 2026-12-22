from datetime import date, timedelta
from uuid import uuid4

from test_library import exercise
from test_meals import meal_case
from test_plans import today
from test_profiles import account, connect


def test_meal_history_uses_actual_dates_and_redacts_old_plan_for_new_coach():
    student, identifier, coach, day, relation = meal_case()
    slot = day["meals"][0]
    reference = slot["items"][0]["foodVersionId"]
    records = []
    for offset in (3, 0, 1):
        meal_id = str(uuid4())
        response = student.put(
            f"/api/v1/meals/{meal_id}",
            json={
                "revision": 0,
                "mealSlotId": slot["id"] if offset == 0 else None,
                "eatenOn": (
                    date.fromisoformat(today()) - timedelta(days=offset)
                ).isoformat(),
                "name": "原教练的餐次标题" if offset == 0 else "加餐",
                "status": "recorded",
                "items": [{"foodVersionId": reference, "grams": 150}],
            },
            headers={"Idempotency-Key": str(uuid4())},
        )
        assert response.status_code == 200, response.text
        records.append(response.json())
    path = f"/api/v1/students/{identifier}/meals"
    first = student.get(path, params={"limit": 1})
    assert first.status_code == 200, first.text
    assert first.json()["items"][0]["id"] == records[1]["id"]
    second = student.get(
        path, params={"limit": 1, "cursor": first.json()["nextCursor"]}
    ).json()
    assert second["items"][0]["id"] == records[2]["id"]
    third = student.get(
        path, params={"limit": 1, "cursor": second["nextCursor"]}
    ).json()
    assert third["items"][0]["id"] == records[0]["id"] and third["nextCursor"] is None
    assert (
        student.post(
            f"/api/v1/relationships/{relation['id']}/end", json={"confirm": True}
        ).status_code
        == 204
    )
    next_coach, _, _ = account("coach")
    connect(next_coach, student)
    assert coach.get(path).status_code == 404
    shared = next_coach.get(path)
    assert shared.status_code == 200, shared.text
    assert all(
        row["mealSlotId"] is None and row["canDiscuss"] is False
        for row in shared.json()["items"]
    )
    assert "原教练的餐次标题" not in shared.text
    assert shared.json()["items"][0]["actual"]["energyKcal"] == 180
    assert [row["name"] for row in shared.json()["items"]][1:] == ["加餐", "加餐"]


def test_workout_history_filters_stable_exercise_across_actual_records():
    student, identifier, _ = account()
    admin, _, _ = account("admin")
    refs = [
        admin.post("/api/v1/admin/library/exercises", json=exercise()).json()
        for _ in range(2)
    ]
    records = []
    for ref in refs:
        response = student.post(
            "/api/v1/workouts",
            json={
                "performedOn": today(),
                "exercises": [{"exerciseVersionId": ref["versionId"], "setCount": 1}],
            },
            headers={"Idempotency-Key": str(uuid4())},
        )
        assert response.status_code == 201, response.text
        records.append(response.json())
    path = f"/api/v1/students/{identifier}/workouts"
    result = student.get(path, params={"exerciseId": refs[0]["id"]})
    assert result.status_code == 200, result.text
    assert [row["id"] for row in result.json()["items"]] == [records[0]["id"]]
