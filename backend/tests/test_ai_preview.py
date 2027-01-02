import json

from test_plans import today, training_case
from test_profiles import account, connect


def test_empty_resource_selection_identifies_the_action_needed_for_drafting():
    student, identifier, _ = account()
    coach, _, _ = account("coach")
    relation = connect(coach, student)
    draft = coach.post(
        f"/api/v1/students/{identifier}/drafts",
        json={
            "kind": "training",
            "relationshipId": relation["id"],
            "name": "待补资料",
            "startsOn": today(),
            "endsOn": today(),
            "content": {"sessions": []},
        },
    ).json()
    response = coach.post(
        f"/api/v1/drafts/{draft['id']}/ai-previews",
        json={
            "draftRevision": draft["revision"],
            "resourceVersionIds": [],
            "instruction": "起草训练",
        },
    )
    assert response.status_code == 200, response.text
    preview = response.json()
    assert preview["previewId"] is None and preview["canGenerate"] is False
    assert [item["code"] for item in preview["conflicts"]] == ["AI_RESOURCES_REQUIRED"]
    from test_library import exercise

    admin, _, _ = account("admin")
    resource = admin.post("/api/v1/admin/library/exercises", json=exercise()).json()
    prepared = coach.post(
        f"/api/v1/drafts/{draft['id']}/ai-previews",
        json={
            "draftRevision": draft["revision"],
            "resourceVersionIds": [resource["versionId"]],
            "instruction": "按现有资料起草一次训练",
        },
    )
    assert prepared.status_code == 200, prepared.text
    assert prepared.json()["canGenerate"] is True
    assert prepared.json()["payload"]["profile"]["age"] is None


def test_ready_ai_preview_exposes_exact_minimal_payload_without_personal_ids():
    student, identifier, coach, draft, relation = training_case()
    profile = student.get("/api/v1/me/profile").json()
    assert (
        student.patch(
            "/api/v1/me/profile",
            json={
                "revision": profile["revision"],
                "basic": {"displayName": "私密姓名"},
                "training": {
                    "preferences": "私密姓名联系方式 private@example.com 13800138000"
                },
            },
        ).status_code
        == 200
    )
    ref = draft["content"]["sessions"][0]["exercises"][0]["exerciseVersionId"]
    response = coach.post(
        f"/api/v1/drafts/{draft['id']}/ai-previews",
        json={
            "draftRevision": draft["revision"],
            "resourceVersionIds": [ref],
            "instruction": "把训练移到周五，其他不变",
        },
    )
    assert response.status_code == 200, response.text
    preview = response.json()
    assert preview["canGenerate"] is True and preview["previewId"] is not None
    payload = preview["payload"]
    assert payload["profile"]["age"] > 0
    assert payload["resources"][0]["versionId"] == ref
    serialized = json.dumps(payload, ensure_ascii=False)
    for secret in (
        identifier,
        relation["id"],
        draft["id"],
        "私密姓名",
        "private@example.com",
        "13800138000",
        profile["basic"]["birthDate"],
    ):
        assert secret not in serialized
    for key in (
        "email",
        "studentId",
        "coachId",
        "displayName",
        "birthDate",
        "photos",
        "messages",
        "privateNote",
    ):
        assert f'"{key}"' not in serialized
    assert (
        student.post(
            f"/api/v1/drafts/{draft['id']}/ai-previews",
            json={
                "draftRevision": 1,
                "resourceVersionIds": [ref],
                "instruction": "起草",
            },
        ).status_code
        == 403
    )
