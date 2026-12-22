from concurrent.futures import ThreadPoolExecutor
from datetime import date, timedelta
from threading import Barrier
from uuid import uuid4

from fastapi.testclient import TestClient
from test_library import exercise
from test_plans import confirm, today, training_case
from test_profiles import HEADERS, account, connect

from app.main import app


def test_status_change_preserves_notes_when_the_field_is_omitted():
    student, _, coach, draft, _ = training_case()
    slot = confirm(coach, draft).json()["workouts"][0]
    log = student.post(
        "/api/v1/workouts",
        json={"slotId": slot["id"], "performedOn": today()},
        headers={"Idempotency-Key": str(uuid4())},
    ).json()
    path = f"/api/v1/workouts/{log['id']}/status"
    first = student.patch(
        path, json={"revision": 1, "status": "skipped", "notes": "当天出差，保留说明"}
    ).json()
    resumed = student.patch(
        path, json={"revision": first["revision"], "status": "in_progress"}
    )
    assert resumed.status_code == 200, resumed.text
    assert resumed.json()["notes"] == "当天出差，保留说明"


def test_workout_history_paginates_by_actual_date_before_random_identifiers():
    student, identifier, _, draft, _ = training_case()
    reference = draft["content"]["sessions"][0]["exercises"][0]["exerciseVersionId"]
    records = []
    for _ in range(3):
        result = student.post(
            "/api/v1/workouts",
            json={
                "slotId": None,
                "performedOn": today(),
                "exercises": [{"exerciseVersionId": reference, "setCount": 1}],
            },
            headers={"Idempotency-Key": str(uuid4())},
        )
        assert result.status_code == 201, result.text
        records.append(result.json())
    ordered = sorted(records, key=lambda row: row["id"])
    for index, row in enumerate(ordered):
        result = student.patch(
            f"/api/v1/workouts/{row['id']}/status",
            json={
                "revision": 1,
                "status": "in_progress",
                "performedOn": (
                    date.fromisoformat(today()) - timedelta(days=2 - index)
                ).isoformat(),
            },
        )
        assert result.status_code == 200, result.text
    cursor = None
    found = []
    for _ in range(3):
        result = student.get(
            f"/api/v1/students/{identifier}/workouts",
            params={"limit": 1, **({"cursor": cursor} if cursor else {})},
        )
        assert result.status_code == 200, result.text
        found.extend(result.json()["items"])
        cursor = result.json()["nextCursor"]
    assert [row["id"] for row in found] == [row["id"] for row in reversed(ordered)]
    assert cursor is None


def test_workout_skip_validation_concurrent_start_and_status_retry():
    student, identifier, coach, draft, _ = training_case()
    slot = confirm(coach, draft).json()["workouts"][0]
    body = {"slotId": slot["id"], "performedOn": today()}
    key = {"Idempotency-Key": str(uuid4())}
    gate = Barrier(2)

    def send(_):
        with TestClient(app, headers=HEADERS) as client:
            client.cookies.update(student.cookies)
            gate.wait(timeout=10)
            return client.post("/api/v1/workouts", json=body, headers=key)

    with ThreadPoolExecutor(2) as pool:
        responses = list(pool.map(send, range(2)))
    assert [r.status_code for r in responses] == [201, 201]
    assert responses[0].json()["id"] == responses[1].json()["id"]
    log = responses[0].json()
    path = f"/api/v1/workouts/{log['id']}/status"
    assert (
        student.patch(path, json={"revision": 1, "status": "completed"}).status_code
        == 422
    )
    assert (
        student.patch(path, json={"revision": 1, "status": "partial"}).status_code
        == 422
    )
    body = {"revision": 1, "status": "skipped"}
    key = {"Idempotency-Key": str(uuid4())}
    assert student.patch(path, json=body, headers=key).status_code == 200
    replay = student.patch(path, json=body, headers=key)
    assert replay.status_code == 200, replay.text
    assert replay.json()["status"] == "skipped"
    assert (
        len(student.get(f"/api/v1/students/{identifier}/workouts").json()["items"]) == 1
    )


def test_independent_training_types_backfill_correction_and_previous_values():
    student, identifier, _ = account()
    admin, _, _ = account("admin")
    resources = [
        admin.post(
            "/api/v1/admin/library/exercises", json=exercise(measureKind=kind)
        ).json()
        for kind in ("weighted_reps", "bodyweight_reps", "timed")
    ]
    body = {
        "slotId": None,
        "performedOn": (date.fromisoformat(today()) - timedelta(days=1)).isoformat(),
        "title": "自主三种动作",
        "exercises": [
            {"exerciseVersionId": r["versionId"], "setCount": 1} for r in resources
        ],
    }
    result = student.post(
        "/api/v1/workouts", json=body, headers={"Idempotency-Key": str(uuid4())}
    )
    assert result.status_code == 201, result.text
    log = result.json()
    assert log["isBackfill"] is True
    cases = [
        {"mode": "weighted", "kg": 40, "reps": 10},
        {"mode": "bodyweight", "reps": 12},
        {"mode": "timed", "seconds": 30},
    ]
    for order, (resource, actual) in enumerate(zip(resources, cases, strict=True), 1):
        result = student.put(
            f"/api/v1/workouts/{log['id']}/exercises/{order}/sets/1",
            json={
                "revision": log["revision"],
                "exerciseVersionId": resource["versionId"],
                **actual,
            },
            headers={"Idempotency-Key": str(uuid4())},
        )
        assert result.status_code == 200, result.text
        log = result.json()
    assert log["summary"] == {
        "savedSets": 3,
        "plannedSets": 3,
        "volumeKg": 400,
        "totalReps": 22,
        "totalSeconds": 30,
    }
    ended = student.patch(
        f"/api/v1/workouts/{log['id']}/status",
        json={"revision": log["revision"], "status": "completed"},
    ).json()
    cleared = student.delete(
        f"/api/v1/workouts/{log['id']}/exercises/2/sets/1",
        params={"revision": ended["revision"]},
        headers={"Idempotency-Key": str(uuid4())},
    )
    assert cleared.status_code == 200, cleared.text
    assert cleared.json()["status"] == "in_progress"
    assert cleared.json()["summary"]["totalReps"] == 10
    next_log = student.post(
        "/api/v1/workouts",
        json={**body, "performedOn": today()},
        headers={"Idempotency-Key": str(uuid4())},
    ).json()
    assert next_log["exercises"][0]["previous"]["sets"][0]["kg"] == 40
    assert next_log["exercises"][0]["sets"] == []
    calendar = student.get(
        f"/api/v1/students/{identifier}/calendar",
        params={"from": body["performedOn"], "to": today()},
    ).json()
    assert calendar["items"] == []
    assert {entry["id"] for entry in calendar["actualWorkouts"]} == {
        log["id"],
        next_log["id"],
    }


def test_disabled_old_plan_executes_and_new_coach_only_reads_actual_values():
    student, identifier, coach, draft, relation = training_case()
    version = confirm(coach, draft).json()
    slot = version["workouts"][0]
    admin, _, _ = account("admin")
    reference = slot["exercises"][0]
    old = admin.get(
        f"/api/v1/library/exercises/{reference['exerciseId']}/versions"
    ).json()["items"][0]
    resource = {
        key: old[key]
        for key in (
            "name",
            "bodyPart",
            "equipment",
            "measureKind",
            "instructions",
            "isDemo",
        )
    }
    assert (
        admin.put(
            f"/api/v1/admin/library/exercises/{reference['exerciseId']}",
            json={**resource, "revision": old["revision"], "enabled": False},
        ).status_code
        == 200
    )
    result = student.post(
        "/api/v1/workouts",
        json={"slotId": slot["id"], "performedOn": today()},
        headers={"Idempotency-Key": str(uuid4())},
    )
    assert result.status_code == 201, result.text
    log = result.json()
    student.post(f"/api/v1/relationships/{relation['id']}/end", json={"confirm": True})
    saved = student.put(
        f"/api/v1/workouts/{log['id']}/exercises/1/sets/1",
        json={
            "revision": 1,
            "exerciseVersionId": reference["exerciseVersionId"],
            "mode": "weighted",
            "kg": 40,
            "reps": 10,
        },
        headers={"Idempotency-Key": str(uuid4())},
    )
    assert saved.status_code == 200, saved.text
    calendar = student.get(
        f"/api/v1/students/{identifier}/calendar",
        params={"from": today(), "to": today()},
    )
    assert calendar.status_code == 200, calendar.text
    training = next(
        item for item in calendar.json()["items"] if item["kind"] == "training"
    )
    assert training["actual"][0]["id"] == log["id"]
    assert training["actual"][0]["volumeKg"] == 400
    next_coach, _, _ = account("coach")
    connect(next_coach, student)
    assert coach.get(f"/api/v1/workouts/{log['id']}").status_code == 404
    shared = next_coach.get(f"/api/v1/workouts/{log['id']}")
    assert shared.status_code == 200, shared.text
    shared = shared.json()
    assert shared["slotId"] is None
    assert shared["summary"]["plannedSets"] is None
    assert shared["exercises"][0]["targetSets"] is None
    assert shared["summary"]["volumeKg"] == 400


def test_planned_workout_saves_two_sets_resumes_and_ends_partial_at_760kg():
    student, identifier, coach, draft, _ = training_case()
    draft["content"]["sessions"][0]["exercises"][0]["sets"].append(
        {"kg": 45, "reps": 8}
    )
    body = {
        key: draft[key]
        for key in (
            "kind",
            "relationshipId",
            "name",
            "startsOn",
            "endsOn",
            "content",
            "revision",
        )
    }
    draft = coach.put(f"/api/v1/drafts/{draft['id']}", json=body).json()
    version = confirm(coach, draft).json()
    slot = version["workouts"][0]
    key = {"Idempotency-Key": str(uuid4())}
    body = {"slotId": slot["id"], "performedOn": today()}
    started = student.post("/api/v1/workouts", json=body, headers=key)
    assert started.status_code == 201, started.text
    log = started.json()
    assert log["summary"]["savedSets"] == 0
    assert (
        student.post("/api/v1/workouts", json=body, headers=key).json()["id"]
        == log["id"]
    )
    for number, kg, reps in ((1, 40, 10), (2, 45, 8)):
        path = f"/api/v1/workouts/{log['id']}/exercises/1/sets/{number}"
        body = {
            "revision": log["revision"],
            "exerciseVersionId": slot["exercises"][0]["exerciseVersionId"],
            "mode": "weighted",
            "kg": kg,
            "reps": reps,
        }
        key = {"Idempotency-Key": str(uuid4())}
        result = student.put(path, json=body, headers=key)
        assert result.status_code == 200, result.text
        log = result.json()
        assert (
            student.put(path, json=body, headers=key).json()["revision"]
            == log["revision"]
        )
    resumed = student.get(f"/api/v1/workouts/{log['id']}").json()
    assert resumed["summary"] == {
        "savedSets": 2,
        "plannedSets": 3,
        "volumeKg": 760,
        "totalReps": 18,
        "totalSeconds": 0,
    }
    ended = student.patch(
        f"/api/v1/workouts/{log['id']}/status",
        json={
            "revision": log["revision"],
            "status": "partial",
            "notes": "时间不足，保留实际值",
        },
    )
    assert ended.status_code == 200, ended.text
    assert ended.json()["status"] == "partial"
    assert ended.json()["endedAt"] is not None
    assert ended.json()["summary"]["volumeKg"] == 760
    listing = student.get(f"/api/v1/students/{identifier}/workouts").json()
    assert len(listing["items"]) == 1
