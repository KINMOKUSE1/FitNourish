from uuid import uuid4

from test_meals import meal_case
from test_plans import today


def test_deleted_meal_retains_feedback_and_restores_same_original_context():
    student, identifier, coach, day, _ = meal_case()
    slot = day["meals"][0]
    meal_id = str(uuid4())
    body = {
        "revision": 0,
        "mealSlotId": slot["id"],
        "eatenOn": today(),
        "name": "早餐",
        "status": "recorded",
        "items": [{"foodVersionId": slot["items"][0]["foodVersionId"], "grams": 150}],
    }
    assert (
        student.put(
            f"/api/v1/meals/{meal_id}",
            json=body,
            headers={"Idempotency-Key": str(uuid4())},
        ).status_code
        == 200
    )
    feedback = coach.post("/api/v1/conversations", json={"mealLogId": meal_id}).json()
    path = f"/api/v1/conversations/{feedback['id']}"
    assert feedback["mealLogId"] == meal_id and feedback["workoutLogId"] is None
    assert (
        coach.post(
            path + "/messages",
            json={"clientMessageId": str(uuid4()), "body": "这餐实际是150克"},
        ).status_code
        == 201
    )
    assert (
        student.delete(
            f"/api/v1/meals/{meal_id}",
            params={"revision": 1},
            headers={"Idempotency-Key": str(uuid4())},
        ).status_code
        == 204
    )
    assert (
        student.get(f"/api/v1/students/{identifier}/nutrition-days/{today()}").json()[
            "actual"
        ]
        is None
    )
    assert student.get(path).json()["recordLabel"] == "记录已移除"
    assert (
        student.get(path + "/messages").json()["items"][0]["body"] == "这餐实际是150克"
    )
    restored = student.put(
        f"/api/v1/meals/{meal_id}",
        json={**body, "revision": 2},
        headers={"Idempotency-Key": str(uuid4())},
    )
    assert restored.status_code == 200, restored.text
    assert student.get(path).json()["recordRemoved"] is False
    assert (
        student.post("/api/v1/conversations", json={"mealLogId": meal_id}).json()["id"]
        == feedback["id"]
    )
