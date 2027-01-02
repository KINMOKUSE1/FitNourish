from uuid import uuid4

from test_plans import confirm, today, training_case


def test_removing_workout_excludes_actuals_keeps_feedback_and_restores_same_slot_id():
    student, identifier, coach, draft, _ = training_case()
    version = confirm(coach, draft).json()
    slot = version["workouts"][0]
    log = student.post(
        "/api/v1/workouts",
        json={"slotId": slot["id"], "performedOn": today()},
        headers={"Idempotency-Key": str(uuid4())},
    ).json()
    saved = student.put(
        f"/api/v1/workouts/{log['id']}/exercises/1/sets/1",
        json={
            "revision": 1,
            "exerciseVersionId": slot["exercises"][0]["exerciseVersionId"],
            "mode": "weighted",
            "kg": 40,
            "reps": 10,
        },
        headers={"Idempotency-Key": str(uuid4())},
    )
    assert saved.status_code == 200
    feedback = coach.post(
        "/api/v1/conversations", json={"workoutLogId": log["id"]}
    ).json()
    path = f"/api/v1/conversations/{feedback['id']}"
    assert (
        coach.post(
            path + "/messages",
            json={"clientMessageId": str(uuid4()), "body": "确认这是误录"},
        ).status_code
        == 201
    )
    headers = {"Idempotency-Key": str(uuid4())}
    deleted = student.delete(
        f"/api/v1/workouts/{log['id']}", params={"revision": 2}, headers=headers
    )
    assert deleted.status_code == 204, deleted.text
    assert (
        student.delete(
            f"/api/v1/workouts/{log['id']}", params={"revision": 2}, headers=headers
        ).status_code
        == 204
    )
    assert student.get(f"/api/v1/workouts/{log['id']}").status_code == 404
    assert student.get(f"/api/v1/students/{identifier}/workouts").json()["items"] == []
    calendar = student.get(
        f"/api/v1/students/{identifier}/calendar",
        params={"from": today(), "to": today()},
    ).json()
    assert calendar["actualWorkouts"] == []
    assert calendar["items"][0]["actual"] is None
    context = student.get(path).json()
    assert context["recordRemoved"] is True and context["recordLabel"] == "记录已移除"
    assert student.get(path + "/messages").json()["items"][0]["body"] == "确认这是误录"
    restored = student.post(
        "/api/v1/workouts",
        json={"slotId": slot["id"], "performedOn": today()},
        headers={"Idempotency-Key": str(uuid4())},
    )
    assert restored.status_code == 201, restored.text
    assert restored.json()["id"] == log["id"]
    assert restored.json()["summary"]["savedSets"] == 0
    assert student.get(path).json()["recordRemoved"] is False
    assert (
        student.post("/api/v1/conversations", json={"workoutLogId": log["id"]}).json()[
            "id"
        ]
        == feedback["id"]
    )
