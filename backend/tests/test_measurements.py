from concurrent.futures import ThreadPoolExecutor
from threading import Barrier
from uuid import uuid4

from fastapi.testclient import TestClient
from test_profiles import HEADERS, account, connect

from app.main import app


def test_measurements_validate_time_ranges_precision_and_cursors():
    student, student_id, _ = account()
    path = f"/api/v1/students/{student_id}/measurements"
    body = {"metric": "weight_kg", "value": 80, "measuredAt": "2026-01-01T02:00:00Z"}
    for changes in (
        {"value": 0.001},
        {"value": -1},
        {"measuredAt": "2099-01-01T02:00:00Z"},
        {"measuredAt": "2026-01-01T02:00:00"},
        {"metric": "body_fat_percent", "value": 101},
        {"metric": "waist_cm", "value": 301},
    ):
        assert student.post(path, json={**body, **changes}).status_code == 422
    assert student.get(path, params={"cursor": "not_a_cursor"}).status_code == 422


def test_stage_without_baseline_does_not_invent_progress():
    student, student_id, _ = account()
    path = f"/api/v1/students/{student_id}/goals"
    body = {
        "primaryGoal": "减脂",
        "targetWeightKg": 70,
        "startsOn": "2026-01-01",
        "expectedCurrentId": None,
    }
    assert (
        student.post(
            path,
            json={**body, "targetWeightKg": 0.001},
            headers={"Idempotency-Key": str(uuid4())},
        ).status_code
        == 422
    )
    assert (
        student.post(
            path, json=body, headers={"Idempotency-Key": str(uuid4())}
        ).status_code
        == 201
    )
    summary = student.get(path).json()["summary"]
    assert summary["mode"] == "no_baseline"
    assert summary["progressPercent"] is None


def test_goal_progress_clamps_bar_but_keeps_actual_change():
    student, identifier, _ = account()
    path = f"/api/v1/students/{identifier}"
    student.post(
        path + "/measurements",
        json={"metric": "weight_kg", "value": 80, "measuredAt": "2026-01-01T02:00:00Z"},
    )
    assert (
        student.post(
            path + "/goals",
            json={
                "primaryGoal": "减脂",
                "targetWeightKg": 70,
                "startsOn": "2026-01-01",
                "expectedCurrentId": None,
            },
            headers={"Idempotency-Key": str(uuid4())},
        ).status_code
        == 201
    )
    for value, when, percent, change in (
        (85, "2026-01-02T02:00:00Z", 0, 5),
        (68, "2026-01-03T02:00:00Z", 100, -12),
    ):
        student.post(
            path + "/measurements",
            json={"metric": "weight_kg", "value": value, "measuredAt": when},
        )
        summary = student.get(path + "/goals").json()["summary"]
        assert (summary["progressPercent"], summary["actualChangeKg"]) == (
            percent,
            change,
        )


def test_current_coach_has_read_access_only_and_loses_it_after_relationship_ends():
    student, student_id, _ = account()
    coach, _, _ = account("coach")
    stranger, _, _ = account("coach")
    admin, _, _ = account("admin")
    relation = connect(coach, student)
    path = f"/api/v1/students/{student_id}"
    body = {"metric": "weight_kg", "value": 80, "measuredAt": "2026-01-01T02:00:00Z"}
    measurement = student.post(f"{path}/measurements", json=body).json()
    for resource in ("measurements", "goals"):
        assert coach.get(f"{path}/{resource}").status_code == 200
        assert stranger.get(f"{path}/{resource}").status_code == 404
        assert admin.get(f"{path}/{resource}").status_code == 403
        assert TestClient(app).get(f"{path}/{resource}").status_code == 401
    assert coach.post(f"{path}/measurements", json=body).status_code == 403
    assert (
        coach.patch(
            f"/api/v1/measurements/{measurement['id']}", json={**body, "revision": 1}
        ).status_code
        == 403
    )
    assert (
        student.post(
            f"/api/v1/relationships/{relation['id']}/end", json={"confirm": True}
        ).status_code
        == 204
    )
    assert coach.get(f"{path}/measurements").status_code == 404
    assert coach.get(f"{path}/goals").status_code == 404


def test_concurrent_goal_creation_keeps_one_stage_and_guards_profile_edits():
    student, student_id, _ = account()
    barrier = Barrier(2)
    path = f"/api/v1/students/{student_id}/goals"
    body = {"primaryGoal": "体能", "startsOn": "2026-01-01", "expectedCurrentId": None}

    def create():
        with TestClient(app, headers=HEADERS, cookies=student.cookies) as client:
            barrier.wait(timeout=10)
            return client.post(
                path, json=body, headers={"Idempotency-Key": str(uuid4())}
            )

    with ThreadPoolExecutor(2) as pool:
        responses = list(pool.map(lambda _: create(), range(2)))
    assert sorted(response.status_code for response in responses) == [201, 409]
    assert len(student.get(path).json()["items"]) == 1
    profile = student.get("/api/v1/me/profile").json()
    assert profile["currentGoalId"] is not None
    assert (
        student.patch(
            "/api/v1/me/profile",
            json={"revision": profile["revision"], "goal": {"primaryGoal": "绕过阶段"}},
        ).status_code
        == 409
    )
    assert student.get(path).json()["summary"]["mode"] == "no_target"


def test_corrections_are_revision_checked_and_same_time_uses_last_correction():
    student, student_id, _ = account()
    path = f"/api/v1/students/{student_id}/measurements"
    payload = {"metric": "weight_kg", "value": 80, "measuredAt": "2026-01-01T02:00:00Z"}
    first = student.post(path, json=payload).json()
    student.post(path, json={**payload, "value": 76})
    changed = student.patch(
        f"/api/v1/measurements/{first['id']}",
        json={**payload, "value": 78, "revision": 1},
    )
    assert changed.status_code == 200
    assert student.get("/api/v1/me/profile").json()["basic"]["weightKg"] == 78
    assert (
        student.patch(
            f"/api/v1/measurements/{first['id']}",
            json={**payload, "value": 99, "revision": 1},
        ).status_code
        == 409
    )
    other, _, _ = account()
    assert (
        other.patch(
            f"/api/v1/measurements/{first['id']}", json={**payload, "revision": 2}
        ).status_code
        == 404
    )


def test_goal_baseline_is_frozen_and_progress_handles_no_target_and_maintenance():
    student, student_id, _ = account()
    measurements = f"/api/v1/students/{student_id}/measurements"
    goals = f"/api/v1/students/{student_id}/goals"
    first = student.post(
        measurements,
        json={"metric": "weight_kg", "value": 80, "measuredAt": "2026-01-01T02:00:00Z"},
    ).json()
    body = {
        "primaryGoal": "减脂",
        "targetWeightKg": 70,
        "startsOn": "2026-01-01",
        "expectedCurrentId": None,
    }
    key = {"Idempotency-Key": str(uuid4())}
    created = student.post(goals, json=body, headers=key)
    assert created.status_code == 201
    assert (
        student.post(goals, json=body, headers=key).json()["id"] == created.json()["id"]
    )
    for value, when in ((76, "2026-01-03T02:00:00Z"), (78, "2026-01-02T02:00:00Z")):
        student.post(
            measurements,
            json={"metric": "weight_kg", "value": value, "measuredAt": when},
        )
    summary = student.get(goals).json()["summary"]
    assert summary["baselineKg"] == 80
    assert summary["latestKg"] == 76
    assert summary["progressPercent"] == 40
    student.patch(
        f"/api/v1/measurements/{first['id']}",
        json={
            "metric": "weight_kg",
            "value": 82,
            "measuredAt": "2026-01-01T02:00:00Z",
            "revision": 1,
        },
    )
    assert student.get(goals).json()["summary"]["baselineKg"] == 80
    next_goal = student.post(
        goals,
        headers={"Idempotency-Key": str(uuid4())},
        json={
            "primaryGoal": "改善体能",
            "targetWeightKg": None,
            "startsOn": "2026-01-04",
            "expectedCurrentId": created.json()["id"],
        },
    )
    assert next_goal.status_code == 201
    assert student.get(goals).json()["summary"]["progressPercent"] is None
    maintain = student.post(
        goals,
        headers={"Idempotency-Key": str(uuid4())},
        json={
            "primaryGoal": "保持",
            "targetWeightKg": 76,
            "startsOn": "2026-01-05",
            "expectedCurrentId": next_goal.json()["id"],
        },
    )
    assert maintain.status_code == 201
    state = student.get(goals).json()
    assert state["summary"]["mode"] == "maintain"
    assert state["summary"]["progressPercent"] is None
    assert len(state["items"]) == 3


def test_measurement_retry_is_idempotent_and_does_not_advance_profile_twice():
    student, student_id, _ = account()
    path = f"/api/v1/students/{student_id}/measurements"
    key = {"Idempotency-Key": str(uuid4())}
    body = {"metric": "weight_kg", "value": 80, "measuredAt": "2026-01-01T02:00:00Z"}
    first = student.post(path, json=body, headers=key)
    second = student.post(path, json=body, headers=key)
    assert first.json()["id"] == second.json()["id"]
    assert student.get("/api/v1/me/profile").json()["revision"] == 1
    assert (
        student.post(path, json={**body, "value": 70}, headers=key).status_code == 409
    )


def test_backfilled_measurements_do_not_replace_newer_metric_values():
    student, student_id, _ = account()
    path = f"/api/v1/students/{student_id}/measurements"
    for metric, value, when in (
        ("weight_kg", 80, "2026-01-01T02:00:00Z"),
        ("weight_kg", 76, "2026-01-03T02:00:00Z"),
        ("weight_kg", 78, "2026-01-02T02:00:00Z"),
        ("body_fat_percent", 22, "2026-01-02T02:00:00Z"),
        ("waist_cm", 82, "2026-01-02T02:00:00Z"),
        ("waist_cm", 81, "2026-01-01T02:00:00Z"),
    ):
        result = student.post(
            path, json={"metric": metric, "value": value, "measuredAt": when}
        )
        assert result.status_code == 201, result.text
    profile = student.get("/api/v1/me/profile").json()
    assert profile["basic"]["weightKg"] == 76
    assert profile["basic"]["bodyFatPercent"] == 22
    assert profile["basic"]["waistCm"] == 82
    history = student.get(path).json()["items"]
    assert [item["value"] for item in history if item["metric"] == "weight_kg"] == [
        76,
        78,
        80,
    ]
    first = student.get(path, params={"metric": "weight_kg", "limit": 2}).json()
    second = student.get(
        path, params={"metric": "weight_kg", "limit": 2, "cursor": first["nextCursor"]}
    ).json()
    assert [item["value"] for item in first["items"] + second["items"]] == [76, 78, 80]
