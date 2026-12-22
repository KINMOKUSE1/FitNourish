from datetime import date, timedelta
from uuid import uuid4

from test_plan_lifecycle import edit_draft
from test_plans import confirm, today, training_case


def save_planned(student, slot, status):
    record = student.post(
        "/api/v1/workouts",
        json={"slotId": slot["id"], "performedOn": slot["day"]},
        headers={"Idempotency-Key": str(uuid4())},
    ).json()
    exercise = slot["exercises"][0]
    for index, target in enumerate(
        exercise["sets"][: 1 if status == "partial" else 2], 1
    ):
        result = student.put(
            f"/api/v1/workouts/{record['id']}/exercises/1/sets/{index}",
            json={
                "revision": record["revision"],
                "exerciseVersionId": exercise["exerciseVersionId"],
                "mode": "weighted",
                "kg": target["kg"],
                "reps": target["reps"],
            },
            headers={"Idempotency-Key": str(uuid4())},
        )
        assert result.status_code == 200, result.text
        record = result.json()
    response = student.patch(
        f"/api/v1/workouts/{record['id']}/status",
        json={"revision": record["revision"], "status": status},
    )
    assert response.status_code == 200, response.text
    return response.json()


def test_past_plans_complete_two_of_three_rest_day_keeps_streak_and_own_is_actual_only(
    business_clock,
):
    student, identifier, coach, draft, _ = training_case()
    current = date.fromisoformat(today())
    start = current - timedelta(days=4)
    business_clock.current_day = start
    original = draft["content"]["sessions"][0]
    draft = edit_draft(
        coach,
        draft,
        startsOn=start.isoformat(),
        endsOn=(current - timedelta(days=1)).isoformat(),
        content={
            "sessions": [
                {
                    **original,
                    "id": str(uuid4()),
                    "day": (start + timedelta(days=offset)).isoformat(),
                }
                for offset in (0, 2, 3)
            ]
        },
    )
    version = confirm(coach, draft).json()
    business_clock.current_day = current
    for slot, status in zip(
        version["workouts"], ("partial", "completed", "completed"), strict=True
    ):
        save_planned(student, slot, status)
    reference = original["exercises"][0]["exerciseVersionId"]
    autonomous = student.post(
        "/api/v1/workouts",
        json={
            "performedOn": (current - timedelta(days=1)).isoformat(),
            "exercises": [{"exerciseVersionId": reference, "setCount": 1}],
        },
        headers={"Idempotency-Key": str(uuid4())},
    ).json()
    assert (
        student.put(
            f"/api/v1/workouts/{autonomous['id']}/exercises/1/sets/1",
            json={
                "revision": 1,
                "exerciseVersionId": reference,
                "mode": "weighted",
                "kg": 10,
                "reps": 10,
            },
            headers={"Idempotency-Key": str(uuid4())},
        ).status_code
        == 200
    )
    response = student.get(
        f"/api/v1/students/{identifier}/progress", params={"days": 7}
    )
    assert response.status_code == 200, response.text
    report = response.json()
    assert report["training"]["ended"]["plan"] == {
        "scheduled": 3,
        "completed": 2,
        "partial": 1,
        "skipped": 0,
        "missed": 0,
        "unfinished": 0,
        "completionRate": 66.7,
        "streak": 2,
    }
    assert report["training"]["ended"]["actual"]["volumeKg"] == 2020
    assert report["training"]["ended"]["actual"]["workoutCount"] == 4
    assert report["training"]["ended"]["actual"]["activeDays"] == 3
    assert report["training"]["today"]["plan"]["scheduled"] == 0


def test_backfill_and_removal_recompute_each_plan_status_without_changing_denominator(
    business_clock,
):
    student, identifier, coach, draft, _ = training_case()
    current = date.fromisoformat(today())
    start = current - timedelta(days=5)
    business_clock.current_day = start
    original = draft["content"]["sessions"][0]
    draft = edit_draft(
        coach,
        draft,
        startsOn=start.isoformat(),
        endsOn=(current - timedelta(days=1)).isoformat(),
        content={
            "sessions": [
                {
                    **original,
                    "id": str(uuid4()),
                    "day": (start + timedelta(days=i)).isoformat(),
                }
                for i in range(5)
            ]
        },
    )
    slots = confirm(coach, draft).json()["workouts"]
    business_clock.current_day = current
    save_planned(student, slots[0], "completed")
    partial = save_planned(student, slots[1], "partial")
    for index in (2, 4):
        response = student.post(
            "/api/v1/workouts",
            json={"slotId": slots[index]["id"], "performedOn": slots[index]["day"]},
            headers={"Idempotency-Key": str(uuid4())},
        )
        assert response.status_code == 201, response.text
        if index == 2:
            row = response.json()
            assert (
                student.patch(
                    f"/api/v1/workouts/{row['id']}/status",
                    json={"revision": row["revision"], "status": "skipped"},
                ).status_code
                == 200
            )
    path = f"/api/v1/students/{identifier}/progress"
    plan = student.get(path).json()["training"]["ended"]["plan"]
    assert plan == {
        "scheduled": 5,
        "completed": 1,
        "partial": 1,
        "skipped": 1,
        "missed": 1,
        "unfinished": 1,
        "completionRate": 20,
        "streak": 0,
    }
    save_planned(student, slots[3], "completed")
    assert student.get(path).json()["training"]["ended"]["plan"]["completionRate"] == 40
    assert (
        student.delete(
            f"/api/v1/workouts/{partial['id']}",
            params={"revision": partial["revision"]},
            headers={"Idempotency-Key": str(uuid4())},
        ).status_code
        == 204
    )
    result = student.get(path).json()["training"]["ended"]
    assert result["plan"]["scheduled"] == 5
    assert result["plan"]["missed"] == 1 and result["plan"]["partial"] == 0
    assert result["actual"]["volumeKg"] == 1520
