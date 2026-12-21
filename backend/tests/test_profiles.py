import os
import subprocess
import sys
from concurrent.futures import ThreadPoolExecutor
from datetime import UTC, datetime, timedelta
from pathlib import Path
from threading import Barrier
from uuid import uuid4

from fastapi.testclient import TestClient

from app.main import app

HEADERS = {"Origin": "http://127.0.0.1:5173", "X-FitNourish-Request": "web"}


def account(role="student"):
    client = TestClient(app, headers=HEADERS)
    email = f"profile-{uuid4()}@example.com"
    if role == "admin":
        created = subprocess.run(
            [
                sys.executable,
                "-m",
                "app.bootstrap_admin",
                "--email",
                email,
                "--password-stdin",
            ],
            cwd=Path(__file__).parents[1],
            input="Example51!\nExample51!\n",
            text=True,
            capture_output=True,
            env=os.environ.copy(),
            timeout=30,
        )
        assert created.returncode == 0, created.stderr
    else:
        result = client.post(
            "/api/v1/accounts",
            json={"email": email, "password": "Example51!", "role": role},
        )
        assert result.status_code == 201
    assert (
        client.post(
            "/api/v1/sessions",
            json={"email": email, "password": "Example51!", "remember": False},
        ).status_code
        == 200
    )
    return client, client.get("/api/v1/me").json()["id"], email


def test_student_saves_partial_onboarding_and_resumes_after_login():
    student, _, email = account()
    initial = student.get("/api/v1/me/profile")
    assert initial.status_code == 200
    assert initial.json()["revision"] == 0
    body = {
        "revision": 0,
        "resumeStep": "diet",
        "basic": {
            "displayName": "小林",
            "birthDate": "2000-03-12",
            "sex": "female",
            "heightCm": 168,
            "weightKg": 80,
            "bodyFatPercent": 28,
            "waistCm": 85,
        },
        "goal": {"primaryGoal": "改善体能", "targetWeightKg": 70},
        "training": {
            "experience": "beginner",
            "daysPerWeek": 3,
            "sessionMinutes": 45,
            "location": "健身房",
            "activityLevel": "light",
        },
        "diet": {"dietType": "普通饮食"},
        "health": {"status": "known", "details": "手腕活动受限"},
    }
    saved = student.patch("/api/v1/me/profile", json=body)
    assert saved.status_code == 200, saved.text
    assert saved.json()["revision"] == 1
    assert saved.json()["basic"]["weightKg"] == 80
    assert saved.json()["diet"]["mealsPerDay"] is None
    assert student.delete("/api/v1/sessions/current").status_code == 204
    student.post(
        "/api/v1/sessions",
        json={"email": email, "password": "Example51!", "remember": False},
    )
    resumed = student.get("/api/v1/me/profile").json()
    assert resumed == saved.json()


def training_ready():
    return {
        "basic": {
            "displayName": "学员",
            "birthDate": "2000-01-01",
            "sex": "male",
            "heightCm": 175,
            "weightKg": 80,
        },
        "goal": {"primaryGoal": "提升体能"},
        "training": {
            "experience": "beginner",
            "daysPerWeek": 3,
            "sessionMinutes": 45,
            "location": "家中",
            "activityLevel": "light",
        },
        "health": {"status": "none"},
    }


def test_preparation_counts_only_required_fields_and_separates_plan_kinds():
    student, _, _ = account()
    result = student.patch(
        "/api/v1/me/profile", json={"revision": 0, **training_ready()}
    )
    assert result.status_code == 200
    view = result.json()
    assert view["completion"]["completed"] == 12
    assert view["completion"]["required"] == 15
    assert view["completion"]["percent"] == 80
    assert view["readiness"]["training"]["ready"] is True
    assert [
        item["path"] for item in view["readiness"]["nutrition"]["missingFields"]
    ] == ["diet.dietType", "diet.mealsPerDay", "diet.allergies"]
    filled = student.patch(
        "/api/v1/me/profile",
        json={
            "revision": view["revision"],
            "diet": {"dietType": "普通饮食", "mealsPerDay": 3, "allergies": "none"},
        },
    ).json()
    assert filled["completion"]["percent"] == 100
    assert filled["readiness"]["nutrition"]["ready"] is True
    assert filled["basic"]["displayName"] == "学员"


def connect(coach, student, expected=None):
    coach.put(
        "/api/v1/me/coach-profile",
        json={"displayName": "教练", "introduction": "指导介绍"},
    )
    invitation = coach.post(
        "/api/v1/invitations",
        json={"expiresAt": (datetime.now(UTC) + timedelta(days=1)).isoformat()},
    ).json()
    response = student.post(
        "/api/v1/invitations/accept",
        headers={"Idempotency-Key": str(uuid4())},
        json={"code": invitation["code"], "expectedRelationshipId": expected},
    )
    assert response.status_code == 201
    return response.json()


def test_only_current_coach_can_read_student_self_report_and_never_rewrite_it():
    student, student_id, _ = account()
    coach, _, _ = account("coach")
    unrelated, _, _ = account("coach")
    student.patch(
        "/api/v1/me/profile",
        json={
            "revision": 0,
            "basic": {"displayName": "私人学员资料"},
            "health": {"status": "known", "details": "学员自述限制"},
        },
    )
    relation = connect(coach, student)
    path = f"/api/v1/students/{student_id}/profile"
    view = coach.get(path)
    assert view.status_code == 200
    assert view.json()["health"]["details"] == "学员自述限制"
    assert (
        coach.patch(
            path, json={"revision": 1, "health": {"details": "教练改写"}}
        ).status_code
        == 405
    )
    assert (
        coach.patch(
            "/api/v1/me/profile",
            json={"revision": 0, "basic": {"displayName": "教练改写"}},
        ).status_code
        == 403
    )
    denied = unrelated.get(path)
    assert denied.status_code == 404
    assert "学员自述限制" not in denied.text
    student.post(f"/api/v1/relationships/{relation['id']}/end", json={"confirm": True})
    assert coach.get(path).status_code == 404
    connect(unrelated, student)
    assert unrelated.get(path).json()["basic"]["displayName"] == "私人学员资料"


def test_coach_suggestion_is_delivered_without_rewriting_and_retry_is_not_duplicated():
    student, student_id, _ = account()
    coach, _, _ = account("coach")
    next_coach, _, _ = account("coach")
    relation = connect(coach, student)
    student.patch(
        "/api/v1/me/profile", json={"revision": 0, "basic": {"displayName": "本人填写"}}
    )
    path = f"/api/v1/students/{student_id}/profile-suggestions"
    key = {"Idempotency-Key": str(uuid4())}
    body = {"body": "请补充每周可训练天数", "step": "training"}
    sent = coach.post(path, json=body, headers=key)
    assert sent.status_code == 201
    assert coach.post(path, json=body, headers=key).json()["id"] == sent.json()["id"]
    received = student.get("/api/v1/me/profile-suggestions").json()["items"]
    assert [item["body"] for item in received] == [body["body"]]
    assert student.get("/api/v1/me/profile").json()["revision"] == 1
    assert (
        student.get("/api/v1/me/profile").json()["basic"]["displayName"] == "本人填写"
    )
    notices = student.get("/api/v1/notifications").json()["items"]
    assert sum(item["kind"] == "profile_suggestion" for item in notices) == 1
    connect(next_coach, student, relation["id"])
    assert next_coach.get(path).json()["items"] == []
    assert (
        coach.post(
            path, json=body, headers={"Idempotency-Key": str(uuid4())}
        ).status_code
        == 404
    )
    assert len(student.get("/api/v1/me/profile-suggestions").json()["items"]) == 1


def test_known_conditions_require_details_and_changed_answers_remove_old_details():
    student, _, _ = account()
    initial = student.patch(
        "/api/v1/me/profile",
        json={
            "revision": 0,
            "health": {"status": "known"},
            "diet": {"allergies": "known"},
        },
    ).json()
    missing = {
        item["path"] for item in initial["readiness"]["nutrition"]["missingFields"]
    }
    assert {"health.details", "diet.allergyDetails"} <= missing
    filled = student.patch(
        "/api/v1/me/profile",
        json={
            "revision": 1,
            "health": {"details": "旧限制"},
            "diet": {"allergyDetails": "旧过敏"},
        },
    ).json()
    assert filled["health"]["details"] == "旧限制"
    changed = student.patch(
        "/api/v1/me/profile",
        json={
            "revision": 2,
            "health": {"status": "unknown"},
            "diet": {"allergies": "none"},
        },
    ).json()
    assert changed["health"]["details"] is None
    assert changed["diet"]["allergyDetails"] is None
    assert len(changed["warnings"]) == 1


def test_empty_or_null_profile_updates_are_rejected_without_creating_revision():
    student, _, _ = account()
    for body in ({"revision": 0}, {"revision": 0, "basic": None}):
        result = student.patch("/api/v1/me/profile", json=body)
        assert result.status_code == 422
    assert student.get("/api/v1/me/profile").json()["revision"] == 0


def test_concurrent_profile_edits_reject_one_stale_revision_without_lost_update():
    student, _, _ = account()
    gate = Barrier(2)

    def save(name):
        with TestClient(app, headers=HEADERS) as client:
            client.cookies.update(student.cookies)
            gate.wait(timeout=10)
            return client.patch(
                "/api/v1/me/profile",
                json={"revision": 0, "basic": {"displayName": name}},
            )

    with ThreadPoolExecutor(max_workers=2) as pool:
        results = list(pool.map(save, ("第一台设备", "第二台设备")))
    assert sorted(result.status_code for result in results) == [200, 409]
    winner = next(result.json() for result in results if result.status_code == 200)
    assert (
        student.get("/api/v1/me/profile").json()["basic"]["displayName"]
        == winner["basic"]["displayName"]
    )


def test_unrelated_edits_do_not_create_new_measurements_and_invalid_fields_are_safe():
    student, _, _ = account()
    first = student.patch(
        "/api/v1/me/profile", json={"revision": 0, "basic": {"weightKg": 80}}
    ).json()
    second = student.patch(
        "/api/v1/me/profile",
        json={"revision": 1, "basic": {"displayName": "改昵称", "weightKg": 80}},
    ).json()
    assert (
        second["latestMeasurements"]["weight_kg"]["id"]
        == first["latestMeasurements"]["weight_kg"]["id"]
    )
    for group in (
        {"basic": {"weightKg": -1}},
        {"basic": {"birthDate": "2099-01-01"}},
        {"training": {"daysPerWeek": 8}},
        {"training": {"daysPerWeek": True}},
        {"diet": {"unexpected": "PRIVATE_INPUT"}},
    ):
        failed = student.patch("/api/v1/me/profile", json={"revision": 2, **group})
        assert failed.status_code == 422
        assert "PRIVATE_INPUT" not in failed.text
    assert student.get("/api/v1/me/profile").json()["revision"] == 2
    assert student.get("/api/v1/me/profile").headers["cache-control"] == "no-store"


def test_admin_and_anonymous_users_cannot_read_profiles_notes_or_suggestions():
    student, student_id, _ = account()
    coach, _, _ = account("coach")
    admin, _, _ = account("admin")
    relation = connect(coach, student)
    student.patch(
        "/api/v1/me/profile",
        json={
            "revision": 0,
            "health": {"status": "known", "details": "PRIVATE_HEALTH_51"},
        },
    )
    coach.put(
        f"/api/v1/relationships/{relation['id']}/private-note",
        json={"revision": 0, "body": "PRIVATE_NOTE_51"},
    )
    for client, status in ((admin, 403), (TestClient(app, headers=HEADERS), 401)):
        for path in (
            f"/api/v1/students/{student_id}/profile",
            f"/api/v1/relationships/{relation['id']}/private-note",
            f"/api/v1/students/{student_id}/profile-suggestions",
            "/api/v1/me/profile",
        ):
            response = client.get(path)
            assert response.status_code == status
            assert "PRIVATE_HEALTH_51" not in response.text
            assert "PRIVATE_NOTE_51" not in response.text


def test_reset_coach_credentials_block_access_to_private_resources():
    student, student_id, _ = account()
    coach, coach_id, coach_email = account("coach")
    admin, _, _ = account("admin")
    relation = connect(coach, student)
    reset = admin.post(f"/api/v1/admin/accounts/{coach_id}/password-reset").json()[
        "temporaryCredential"
    ]
    path = f"/api/v1/students/{student_id}/profile"
    assert coach.get(path).status_code == 401
    coach.post(
        "/api/v1/sessions",
        json={"email": coach_email, "password": reset, "remember": False},
    )
    assert coach.get(path).status_code == 403
    assert (
        coach.get(f"/api/v1/relationships/{relation['id']}/private-note").status_code
        == 403
    )


def test_concurrent_suggestion_retry_has_one_message_and_one_notification():
    student, student_id, _ = account()
    coach, _, _ = account("coach")
    connect(coach, student)
    gate = Barrier(2)
    key = str(uuid4())
    path = f"/api/v1/students/{student_id}/profile-suggestions"

    def send(_):
        with TestClient(app, headers=HEADERS) as client:
            client.cookies.update(coach.cookies)
            gate.wait(timeout=10)
            return client.post(
                path, headers={"Idempotency-Key": key}, json={"body": "请补充资料"}
            )

    with ThreadPoolExecutor(max_workers=2) as pool:
        responses = list(pool.map(send, range(2)))
    assert [response.status_code for response in responses] == [201, 201]
    assert responses[0].json()["id"] == responses[1].json()["id"]
    assert len(student.get("/api/v1/me/profile-suggestions").json()["items"]) == 1
    assert (
        sum(
            item["kind"] == "profile_suggestion"
            for item in student.get("/api/v1/notifications").json()["items"]
        )
        == 1
    )
    assert (
        coach.post(
            path, headers={"Idempotency-Key": key}, json={"body": "不同建议"}
        ).status_code
        == 409
    )


def test_suggestions_paginate_and_remain_private_between_students():
    student, student_id, _ = account()
    other, _, _ = account()
    coach, _, _ = account("coach")
    connect(coach, student)
    for body in ("建议一", "建议二"):
        response = coach.post(
            f"/api/v1/students/{student_id}/profile-suggestions",
            headers={"Idempotency-Key": str(uuid4())},
            json={"body": body},
        )
        assert response.status_code == 201
    first = student.get("/api/v1/me/profile-suggestions?limit=1").json()
    second = student.get(
        "/api/v1/me/profile-suggestions",
        params={"limit": 1, "cursor": first["nextCursor"]},
    ).json()
    assert {item["body"] for item in first["items"] + second["items"]} == {
        "建议一",
        "建议二",
    }
    assert second["nextCursor"] is None
    assert other.get("/api/v1/me/profile-suggestions").json()["items"] == []
    assert student.get("/api/v1/me/profile-suggestions?cursor=bad").status_code == 422


def test_private_note_is_author_only_even_after_replacement_and_rebinding():
    student, _, _ = account()
    coach, _, _ = account("coach")
    next_coach, _, _ = account("coach")
    relation = connect(coach, student)
    path = f"/api/v1/relationships/{relation['id']}/private-note"
    empty = coach.get(path)
    assert empty.status_code == 200
    assert empty.json()["revision"] == 0
    saved = coach.put(path, json={"revision": 0, "body": "教练的私人观察"})
    assert saved.status_code == 200
    assert saved.json()["body"] == "教练的私人观察"
    assert student.get(path).status_code == 403
    assert next_coach.get(path).status_code == 404
    replacement = connect(next_coach, student, relation["id"])
    assert coach.get(path).json()["body"] == "教练的私人观察"
    assert next_coach.get(path).status_code == 404
    new_path = f"/api/v1/relationships/{replacement['id']}/private-note"
    assert next_coach.get(new_path).json()["body"] == ""
    assert (
        coach.put(path, json={"revision": 0, "body": "旧版本覆盖"}).status_code == 409
    )
    student.post(
        f"/api/v1/relationships/{replacement['id']}/end", json={"confirm": True}
    )
    rebound = connect(coach, student)
    assert (
        coach.get(
            f"/api/v1/students/{rebound['studentId']}/profile",
            params={"relationshipId": relation["id"]},
        ).status_code
        == 409
    )
    assert (
        coach.post(
            f"/api/v1/students/{rebound['studentId']}/profile-suggestions",
            headers={"Idempotency-Key": str(uuid4())},
            json={"body": "过期页面建议", "expectedRelationshipId": relation["id"]},
        ).status_code
        == 409
    )
    assert (
        coach.get(f"/api/v1/relationships/{rebound['id']}/private-note").json()["body"]
        == ""
    )
