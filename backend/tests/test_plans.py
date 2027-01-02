from concurrent.futures import ThreadPoolExecutor
from datetime import datetime
from threading import Barrier
from uuid import uuid4
from zoneinfo import ZoneInfo

from fastapi.testclient import TestClient
from test_library import exercise
from test_profiles import HEADERS, account, connect, training_ready

from app.main import app


def today():
    return datetime.now(ZoneInfo("Asia/Shanghai")).date().isoformat()


def test_plan_quantities_reject_precision_that_would_change_on_delivery():
    _, identifier, coach, _, relation = training_case()
    path = f"/api/v1/students/{identifier}/drafts"
    common = {"name": "精度边界", "relationshipId": relation["id"]}
    result = coach.post(
        path,
        json={
            **common,
            "kind": "training",
            "content": {"sessions": [{"exercises": [{"sets": [{"kg": 0.001}]}]}]},
        },
    )
    assert result.status_code == 422, result.text
    result = coach.post(
        path,
        json={
            **common,
            "kind": "nutrition",
            "content": {"days": [{"targets": {"proteinG": 0.00001}}]},
        },
    )
    assert result.status_code == 422, result.text


def test_create_and_copy_retries_keep_original_draft_and_generated_identifiers():
    _, identifier, coach, draft, relation = training_case()
    path = f"/api/v1/students/{identifier}/drafts"
    body = {
        "kind": "training",
        "name": "可重试草稿",
        "relationshipId": relation["id"],
        "content": {
            "sessions": [{"title": "未完成", "exercises": [{"sets": [{"reps": 10}]}]}]
        },
    }
    key = {"Idempotency-Key": str(uuid4())}
    first = coach.post(path, json=body, headers=key)
    second = coach.post(path, json=body, headers=key)
    assert first.status_code == second.status_code == 201
    assert first.json()["id"] == second.json()["id"]
    assert first.json()["content"] == second.json()["content"]
    assert (
        coach.post(path, json={**body, "name": "改变意图"}, headers=key).status_code
        == 409
    )
    template_body = {
        "name": "可重试模板",
        "content": {"exercises": draft["content"]["sessions"][0]["exercises"]},
    }
    template_key = {"Idempotency-Key": str(uuid4())}
    template = coach.post(
        "/api/v1/workout-templates", json=template_body, headers=template_key
    ).json()
    assert (
        coach.post(
            "/api/v1/workout-templates", json=template_body, headers=template_key
        ).json()["id"]
        == template["id"]
    )
    copy_path = f"/api/v1/drafts/{draft['id']}/from-template"
    payload = {"draftRevision": 1, "templateId": template["id"], "day": today()}
    copy_key = {"Idempotency-Key": str(uuid4())}
    assert coach.post(copy_path, json=payload, headers=copy_key).status_code == 200
    retry = coach.post(copy_path, json=payload, headers=copy_key)
    assert retry.status_code == 200, retry.text
    assert len(retry.json()["content"]["sessions"]) == 3


def confirm(coach, draft, key=None):
    preview = coach.post(
        f"/api/v1/drafts/{draft['id']}/preview",
        json={"draftRevision": draft["revision"], "effectiveFrom": draft["startsOn"]},
    )
    assert preview.status_code == 200, preview.text
    assert preview.json()["previewId"] is not None, preview.text
    return coach.post(
        f"/api/v1/drafts/{draft['id']}/deliver",
        json={
            "previewId": preview.json()["previewId"],
            "draftRevision": draft["revision"],
        },
        headers={"Idempotency-Key": key or str(uuid4())},
    )


def test_discarding_template_and_draft_preserves_the_independent_copy():
    _, _, coach, draft, _ = training_case()
    template = coach.post(
        "/api/v1/workout-templates",
        json={
            "name": "待删除模板",
            "content": {"exercises": draft["content"]["sessions"][0]["exercises"]},
        },
    ).json()
    copied = coach.post(
        f"/api/v1/drafts/{draft['id']}/from-template",
        json={"draftRevision": 1, "templateId": template["id"], "day": today()},
    )
    assert copied.status_code == 200
    assert (
        coach.delete(
            f"/api/v1/workout-templates/{template['id']}", params={"revision": 1}
        ).status_code
        == 204
    )
    assert coach.get(f"/api/v1/workout-templates/{template['id']}").status_code == 404
    assert (
        len(coach.get(f"/api/v1/drafts/{draft['id']}").json()["content"]["sessions"])
        == 3
    )
    assert (
        coach.delete(
            f"/api/v1/drafts/{draft['id']}", params={"revision": 1}
        ).status_code
        == 409
    )
    assert (
        coach.delete(
            f"/api/v1/drafts/{draft['id']}", params={"revision": 2}
        ).status_code
        == 204
    )
    assert coach.get(f"/api/v1/drafts/{draft['id']}").status_code == 404


def test_ending_relationship_removes_tasks_but_keeps_student_history_private():
    student, identifier, coach, draft, relation = training_case()
    delivered = confirm(coach, draft)
    assert delivered.status_code == 201, delivered.text
    version = delivered.json()
    assert (
        student.post(
            f"/api/v1/relationships/{relation['id']}/end", json={"confirm": True}
        ).status_code
        == 204
    )
    path = f"/api/v1/students/{identifier}/calendar"
    assert (
        student.get(path, params={"from": today(), "to": today()}).json()["items"] == []
    )
    assert student.get(f"/api/v1/plan-versions/{version['id']}").status_code == 200
    assert coach.get(f"/api/v1/plan-versions/{version['id']}").status_code == 404
    next_coach, _, _ = account("coach")
    connect(next_coach, student)
    assert next_coach.get(f"/api/v1/plan-versions/{version['id']}").status_code == 404
    assert (
        next_coach.get(f"/api/v1/students/{identifier}/plan-versions").json()["items"]
        == []
    )


def test_delivery_rechecks_profile_and_rejects_stale_preview_without_writing():
    student, identifier, coach, draft, _ = training_case()
    preview = coach.post(
        f"/api/v1/drafts/{draft['id']}/preview",
        json={"draftRevision": 1, "effectiveFrom": today()},
    ).json()
    assert (
        student.patch(
            "/api/v1/me/profile", json={"revision": 1, "basic": {"weightKg": 76}}
        ).status_code
        == 200
    )
    result = coach.post(
        f"/api/v1/drafts/{draft['id']}/deliver",
        json={"previewId": preview["previewId"], "draftRevision": 1},
        headers={"Idempotency-Key": str(uuid4())},
    )
    assert result.status_code == 409
    assert result.json()["code"] == "PREVIEW_STALE"
    assert (
        student.get(f"/api/v1/students/{identifier}/plan-versions").json()["items"]
        == []
    )


def test_parallel_confirmation_replay_keeps_one_version_and_two_workouts():
    student, identifier, coach, draft, _ = training_case()
    preview = coach.post(
        f"/api/v1/drafts/{draft['id']}/preview",
        json={"draftRevision": 1, "effectiveFrom": today()},
    ).json()
    body = {"previewId": preview["previewId"], "draftRevision": 1}
    key = {"Idempotency-Key": str(uuid4())}
    gate = Barrier(2)

    def send(_):
        with TestClient(app, headers=HEADERS) as client:
            client.cookies.update(coach.cookies)
            gate.wait(timeout=10)
            return client.post(
                f"/api/v1/drafts/{draft['id']}/deliver", json=body, headers=key
            )

    with ThreadPoolExecutor(2) as pool:
        responses = list(pool.map(send, range(2)))
    assert [r.status_code for r in responses] == [201, 201]
    assert responses[0].json()["id"] == responses[1].json()["id"]
    assert (
        len(student.get(f"/api/v1/students/{identifier}/plan-versions").json()["items"])
        == 1
    )


def training_case():
    admin, _, _ = account("admin")
    resource = exercise()
    action = admin.post("/api/v1/admin/library/exercises", json=resource).json()
    student, student_id, _ = account()
    coach, _, _ = account("coach")
    relation = connect(coach, student)
    assert (
        student.patch(
            "/api/v1/me/profile", json={"revision": 0, **training_ready()}
        ).status_code
        == 200
    )
    body = {
        "kind": "training",
        "relationshipId": relation["id"],
        "name": "本周训练",
        "startsOn": today(),
        "endsOn": today(),
        "content": {
            "sessions": [
                {
                    "day": today(),
                    "title": title,
                    "exercises": [
                        {
                            "exerciseVersionId": action["versionId"],
                            "sets": [{"kg": 40, "reps": 10}, {"kg": 45, "reps": 8}],
                        }
                    ],
                }
                for title in ("上午训练", "下午训练")
            ]
        },
    }
    draft = coach.post(f"/api/v1/students/{student_id}/drafts", json=body).json()
    return student, student_id, coach, draft, relation


def test_confirmed_delivery_is_idempotent_visible_on_calendar_and_freezes_profile():
    student, student_id, coach, draft, _ = training_case()
    preview = coach.post(
        f"/api/v1/drafts/{draft['id']}/preview",
        json={"draftRevision": 1, "effectiveFrom": today()},
    ).json()
    body = {"previewId": preview["previewId"], "draftRevision": 1}
    key = {"Idempotency-Key": str(uuid4())}
    path = f"/api/v1/drafts/{draft['id']}/deliver"
    delivered = coach.post(path, json=body, headers=key)
    assert delivered.status_code == 201, delivered.text
    version = delivered.json()
    assert coach.post(path, json=body, headers=key).json()["id"] == version["id"]
    calendar = student.get(
        f"/api/v1/students/{student_id}/calendar",
        params={"from": today(), "to": today()},
    )
    assert calendar.status_code == 200, calendar.text
    assert len(calendar.json()["items"][0]["workouts"]) == 2
    assert [
        workout["title"] for workout in calendar.json()["items"][0]["workouts"]
    ] == ["上午训练", "下午训练"]
    profile = student.get("/api/v1/me/profile").json()
    assert (
        student.patch(
            "/api/v1/me/profile",
            json={"revision": profile["revision"], "basic": {"weightKg": 76}},
        ).status_code
        == 200
    )
    frozen = student.get(f"/api/v1/plan-versions/{version['id']}")
    assert frozen.status_code == 200
    assert frozen.json()["profileSnapshot"]["basic"]["weightKg"] == 80
    assert student.get("/api/v1/me/profile").json()["basic"]["weightKg"] == 76
    assert (
        coach.put(
            f"/api/v1/drafts/{draft['id']}",
            json={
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
            },
        ).status_code
        == 409
    )


def test_training_preview_requires_profile_and_active_items_but_not_diet():
    admin, _, _ = account("admin")
    resource = exercise()
    action = admin.post("/api/v1/admin/library/exercises", json=resource).json()
    student, student_id, _ = account()
    coach, _, _ = account("coach")
    relation = connect(coach, student)
    body = {
        "kind": "training",
        "relationshipId": relation["id"],
        "name": "本周训练",
        "startsOn": today(),
        "endsOn": today(),
        "content": {
            "sessions": [
                {
                    "day": today(),
                    "title": "训练一",
                    "exercises": [
                        {
                            "exerciseVersionId": action["versionId"],
                            "sets": [{"kg": 40, "reps": 10}],
                        }
                    ],
                }
            ]
        },
    }
    draft = coach.post(f"/api/v1/students/{student_id}/drafts", json=body).json()
    path = f"/api/v1/drafts/{draft['id']}/preview"
    request = {"draftRevision": draft["revision"], "effectiveFrom": today()}
    missing = coach.post(path, json=request)
    assert missing.status_code == 200, missing.text
    assert missing.json()["previewId"] is None
    assert "PROFILE_INCOMPLETE" in {
        item["code"] for item in missing.json()["conflicts"]
    }
    student.patch("/api/v1/me/profile", json={"revision": 0, **training_ready()})
    ready = coach.post(path, json=request)
    assert ready.status_code == 200
    assert ready.json()["previewId"] is not None
    assert ready.json()["conflicts"] == []
    assert ready.json()["profileSnapshot"]["basic"]["weightKg"] == 80
    assert (
        admin.put(
            f"/api/v1/admin/library/exercises/{action['id']}",
            json={**resource, "enabled": False, "revision": 1},
        ).status_code
        == 200
    )
    blocked = coach.post(path, json=request).json()
    assert blocked["previewId"] is None
    assert "DISABLED_RESOURCE" in {item["code"] for item in blocked["conflicts"]}


def test_coach_saves_incomplete_private_draft_and_rejects_stale_edits():
    student, student_id, _ = account()
    coach, _, _ = account("coach")
    relation = connect(coach, student)
    path = f"/api/v1/students/{student_id}/drafts"
    body = {
        "kind": "training",
        "relationshipId": relation["id"],
        "name": "待补充的周训练",
        "content": {"sessions": []},
    }
    created = coach.post(path, json=body)
    assert created.status_code == 201, created.text
    draft = created.json()
    assert draft["content"] == {"sessions": []}
    assert coach.get(path).json()["items"][0]["id"] == draft["id"]
    assert student.get(f"/api/v1/drafts/{draft['id']}").status_code == 403
    assert student.get(path).status_code == 403
    changed = coach.put(
        f"/api/v1/drafts/{draft['id']}",
        json={**body, "revision": 1, "name": "已补充的标题"},
    )
    assert changed.status_code == 200
    assert (
        coach.put(
            f"/api/v1/drafts/{draft['id']}", json={**body, "revision": 1}
        ).status_code
        == 409
    )
    student.post(f"/api/v1/relationships/{relation['id']}/end", json={"confirm": True})
    assert coach.get(f"/api/v1/drafts/{draft['id']}").status_code == 404


def test_template_copies_are_independent_and_warn_about_disabled_items():
    admin, _, _ = account("admin")
    resource = exercise()
    action = admin.post("/api/v1/admin/library/exercises", json=resource).json()
    student, student_id, _ = account()
    coach, _, _ = account("coach")
    other, _, _ = account("coach")
    relation = connect(coach, student)
    template = coach.post(
        "/api/v1/workout-templates",
        json={
            "name": "私人三组训练",
            "content": {
                "exercises": [
                    {
                        "exerciseVersionId": action["versionId"],
                        "sets": [{"kg": 40, "reps": 10}] * 3,
                    }
                ]
            },
        },
    )
    assert template.status_code == 201, template.text
    template = template.json()
    assert other.get(f"/api/v1/workout-templates/{template['id']}").status_code == 404
    draft = coach.post(
        f"/api/v1/students/{student_id}/drafts",
        json={
            "kind": "training",
            "relationshipId": relation["id"],
            "name": "本周",
            "startsOn": today(),
            "endsOn": today(),
            "content": {"sessions": []},
        },
    ).json()
    for _ in range(2):
        copied = coach.post(
            f"/api/v1/drafts/{draft['id']}/from-template",
            json={
                "draftRevision": draft["revision"],
                "templateId": template["id"],
                "day": today(),
            },
        )
        assert copied.status_code == 200, copied.text
        draft = copied.json()
    assert len(draft["content"]["sessions"]) == 2
    assert len({s["id"] for s in draft["content"]["sessions"]}) == 2
    draft["content"]["sessions"][0]["exercises"][0]["sets"][0]["kg"] = 50
    changed = coach.put(
        f"/api/v1/drafts/{draft['id']}",
        json={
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
        },
    )
    assert changed.status_code == 200
    assert (
        coach.get(f"/api/v1/workout-templates/{template['id']}").json()["content"][
            "exercises"
        ][0]["sets"][0]["kg"]
        == 40
    )
    assert (
        admin.put(
            f"/api/v1/admin/library/exercises/{action['id']}",
            json={**resource, "revision": 1, "enabled": False},
        ).status_code
        == 200
    )
    assert (
        coach.get(f"/api/v1/drafts/{draft['id']}").json()["resourceWarnings"][0]["code"]
        == "DISABLED_RESOURCE"
    )
