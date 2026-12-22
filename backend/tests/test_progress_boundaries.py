from datetime import UTC, date, datetime, timedelta
from uuid import uuid4

from test_library import exercise
from test_plans import confirm, today, training_case
from test_profiles import account, connect


def test_windows_split_today_and_keep_three_measurement_types_and_no_plan_null():
    student, identifier, _ = account()
    admin, _, _ = account("admin")
    refs = [
        admin.post(
            "/api/v1/admin/library/exercises", json=exercise(measureKind=kind)
        ).json()
        for kind in ("weighted_reps", "bodyweight_reps", "timed")
    ]
    current = date.fromisoformat(today())
    for offset, values in (
        (
            20,
            [
                {"mode": "weighted", "kg": 40, "reps": 10},
                {"mode": "bodyweight", "reps": 12},
                {"mode": "timed", "seconds": 60},
            ],
        ),
        (
            0,
            [
                {"mode": "weighted", "kg": 10, "reps": 10},
                {"mode": "bodyweight", "reps": 15},
                {"mode": "timed", "seconds": 45},
            ],
        ),
    ):
        record = student.post(
            "/api/v1/workouts",
            json={
                "performedOn": (current - timedelta(days=offset)).isoformat(),
                "exercises": [
                    {"exerciseVersionId": ref["versionId"], "setCount": 1}
                    for ref in refs
                ],
            },
            headers={"Idempotency-Key": str(uuid4())},
        ).json()
        for position, (ref, actual) in enumerate(zip(refs, values, strict=True), 1):
            result = student.put(
                f"/api/v1/workouts/{record['id']}/exercises/{position}/sets/1",
                json={
                    "revision": record["revision"],
                    "exerciseVersionId": ref["versionId"],
                    **actual,
                },
                headers={"Idempotency-Key": str(uuid4())},
            )
            assert result.status_code == 200, result.text
            record = result.json()
    path = f"/api/v1/students/{identifier}/progress"
    week = student.get(path, params={"days": 7}).json()
    month = student.get(path, params={"days": 30}).json()
    assert week["training"]["ended"]["actual"]["workoutCount"] == 0
    assert month["training"]["ended"]["actual"] == {
        "workoutCount": 1,
        "activeDays": 1,
        "savedSets": 3,
        "volumeKg": 400,
        "weightedReps": 10,
        "bodyweightReps": 12,
        "timedSeconds": 60,
    }
    assert week["training"]["today"]["actual"]["volumeKg"] == 100
    assert week["training"]["today"]["actual"]["bodyweightReps"] == 15
    assert week["training"]["today"]["actual"]["timedSeconds"] == 45
    assert week["training"]["ended"]["plan"]["completionRate"] is None
    assert week["nutrition"]["ended"]["recordCompleteness"]["rate"] is None
    assert week["nutrition"]["ended"]["nutrients"]["energyKcal"]["rate"] is None
    assert len(month["training"]["daily"]) == 30
    assert student.get(path, params={"days": 14}).status_code == 422


def test_new_coach_sees_old_actuals_without_old_plan_denominators():
    student, identifier, coach, draft, relation = training_case()
    version = confirm(coach, draft).json()
    slot = version["workouts"][0]
    record = student.post(
        "/api/v1/workouts",
        json={"slotId": slot["id"], "performedOn": today()},
        headers={"Idempotency-Key": str(uuid4())},
    ).json()
    assert (
        student.put(
            f"/api/v1/workouts/{record['id']}/exercises/1/sets/1",
            json={
                "revision": 1,
                "exerciseVersionId": slot["exercises"][0]["exerciseVersionId"],
                "mode": "weighted",
                "kg": 40,
                "reps": 10,
            },
            headers={"Idempotency-Key": str(uuid4())},
        ).status_code
        == 200
    )
    path = f"/api/v1/students/{identifier}/progress"
    assert student.get(path).json()["training"]["today"]["plan"]["scheduled"] == 2
    assert (
        student.post(
            f"/api/v1/relationships/{relation['id']}/end", json={"confirm": True}
        ).status_code
        == 204
    )
    next_coach, _, _ = account("coach")
    connect(next_coach, student)
    assert coach.get(path).status_code == 404
    admin, _, _ = account("admin")
    assert admin.get(path).status_code == 403
    stranger, _, _ = account()
    assert stranger.get(path).status_code == 404
    shared = next_coach.get(path)
    assert shared.status_code == 200, shared.text
    assert shared.json()["training"]["today"]["plan"]["scheduled"] == 0
    assert shared.json()["training"]["today"]["actual"]["volumeKg"] == 400
    assert version["id"] not in shared.text
    assert student.get(path).json()["training"]["today"]["plan"]["scheduled"] == 1


def test_shanghai_midnight_moves_actuals_from_today_to_ended(business_clock):
    student, identifier, _ = account()
    admin, _, _ = account("admin")
    ref = admin.post("/api/v1/admin/library/exercises", json=exercise()).json()
    current = date.fromisoformat(today())
    business_clock.instant_utc = datetime.combine(
        current, datetime.min.time(), UTC
    ) + timedelta(hours=15, minutes=59)
    row = student.post(
        "/api/v1/workouts",
        json={
            "performedOn": current.isoformat(),
            "exercises": [{"exerciseVersionId": ref["versionId"], "setCount": 1}],
        },
        headers={"Idempotency-Key": str(uuid4())},
    ).json()
    assert (
        student.put(
            f"/api/v1/workouts/{row['id']}/exercises/1/sets/1",
            json={
                "revision": 1,
                "exerciseVersionId": ref["versionId"],
                "mode": "weighted",
                "kg": 40,
                "reps": 10,
            },
            headers={"Idempotency-Key": str(uuid4())},
        ).status_code
        == 200
    )
    path = f"/api/v1/students/{identifier}/progress"
    before = student.get(path).json()
    assert before["period"]["end"] == current.isoformat()
    assert before["training"]["today"]["actual"]["volumeKg"] == 400
    business_clock.instant_utc += timedelta(minutes=2)
    after = student.get(path).json()
    assert after["period"]["end"] == (current + timedelta(days=1)).isoformat()
    assert after["training"]["today"]["actual"]["volumeKg"] == 0
    assert after["training"]["ended"]["actual"]["volumeKg"] == 400
