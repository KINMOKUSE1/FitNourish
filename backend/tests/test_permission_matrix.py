import json
import os
import subprocess
import sys
from pathlib import Path
from uuid import uuid4

from fastapi.testclient import TestClient
from test_avatars import upload_avatar
from test_profiles import HEADERS, connect

from app.main import app


def test_full_permission_matrix_before_after_switch_grant_and_revoke(
    tmp_path, monkeypatch
):
    monkeypatch.setenv("PRIVATE_FILES_DIR", str(tmp_path / "files"))
    output = tmp_path / "demo.json"
    seeded = subprocess.run(
        [sys.executable, "-m", "app.demo_seed", "--output", str(output)],
        cwd=Path(__file__).parents[1],
        env=os.environ.copy(),
        capture_output=True,
        text=True,
        timeout=90,
    )
    assert seeded.returncode == 0, seeded.stderr
    data = json.loads(output.read_text(encoding="utf-8"))
    clients = {}
    for name, credential in data["accounts"].items():
        client = TestClient(app, headers=HEADERS)
        assert (
            client.post(
                "/api/v1/sessions", json={**credential, "remember": False}
            ).status_code
            == 200
        )
        clients[name] = client
    coach, student = clients["coachA"], clients["student"]
    identifier, relation = data["studentId"], data["relationshipId"]
    private = coach.post(
        "/api/v1/conversations", json={"relationshipId": relation}
    ).json()
    feedback = coach.post(
        "/api/v1/conversations", json={"workoutLogId": data["workoutIds"][0]}
    ).json()
    for conversation in (private, feedback):
        result = coach.post(
            f"/api/v1/conversations/{conversation['id']}/messages",
            json={"clientMessageId": str(uuid4()), "body": "旧关系私密文字-矩阵样例"},
        )
        assert result.status_code == 201, result.text
    note = coach.put(
        f"/api/v1/relationships/{relation}/private-note",
        json={"revision": 0, "body": "仅原教练可见备注-矩阵样例"},
    )
    assert note.status_code == 200
    template = coach.post(
        "/api/v1/workout-templates",
        json={"name": "原教练私人模板", "content": {"exercises": []}},
    )
    assert template.status_code == 201, template.text
    avatar = upload_avatar(student).json()
    stage = coach.post(
        f"/api/v1/students/{identifier}/stage-previews",
        json={"relationshipId": relation, "days": 7},
    ).json()
    copied = coach.post(
        f"/api/v1/plan-versions/{data['trainingVersionId']}/copy",
        headers={"Idempotency-Key": str(uuid4())},
        json={"name": "矩阵私人草稿", "startsOn": data["createdAt"][:10]},
    )
    assert copied.status_code == 201, copied.text
    copied = copied.json()
    ai = coach.post(
        f"/api/v1/drafts/{copied['id']}/ai-previews",
        json={
            "draftRevision": copied["revision"],
            "resourceVersionIds": [data["exercise"]["versionId"]],
            "instruction": "仅核对已保存草稿",
        },
    )
    assert ai.status_code == 200 and ai.json()["previewId"], ai.text
    paths = {
        "profile": f"/students/{identifier}/profile",
        "measurements": f"/students/{identifier}/measurements",
        "goals": f"/students/{identifier}/goals",
        "progress": f"/students/{identifier}/progress",
        "workout": f"/workouts/{data['workoutIds'][0]}",
        "meal": f"/meals/{data['mealId']}",
        "trainingVersion": f"/plan-versions/{data['trainingVersionId']}",
        "nutritionVersion": f"/plan-versions/{data['nutritionVersionId']}",
        "draft": f"/drafts/{copied['id']}",
        "template": f"/workout-templates/{template.json()['id']}",
        "privateNote": f"/relationships/{relation}/private-note",
        "photoMetadata": f"/students/{identifier}/photos",
        "photoOriginal": f"/photos/{data['photoId']}/content?variant=original",
        "photoThumbnail": f"/photos/{data['photoId']}/content?variant=thumbnail",
        "avatarMetadata": f"/accounts/{identifier}/avatar",
        "avatarContent": f"/avatars/{avatar['id']}/content",
        "privateConversation": f"/conversations/{private['id']}",
        "privateMessages": f"/conversations/{private['id']}/messages",
        "feedbackConversation": f"/conversations/{feedback['id']}",
        "feedbackMessages": f"/conversations/{feedback['id']}/messages",
        "aiReview": f"/ai-reviews/{ai.json()['previewId']}",
        "stageReview": f"/stage-reviews/{stage['id']}",
    }
    records = []

    def check(phase, allowed):
        for resource, path in paths.items():
            for actor, client in clients.items():
                response = client.get("/api/v1" + path)
                records.append(
                    {
                        "phase": phase,
                        "resource": resource,
                        "actor": actor,
                        "status": response.status_code,
                        "path": path,
                        "expectedAllowed": actor in allowed[resource],
                    }
                )
                if actor in allowed[resource]:
                    assert response.status_code == 200, (
                        phase,
                        resource,
                        actor,
                        response.text,
                    )
                else:
                    assert response.status_code in (403, 404), (
                        phase,
                        resource,
                        actor,
                        response.text,
                    )
                    assert set(response.json()) <= {"code", "message", "fields"}
                    for marker in (
                        "虚构学员小明",
                        "旧关系私密文字",
                        "仅原教练可见备注",
                        "原教练私人模板",
                    ):
                        assert marker not in response.text

    before = {key: {"student", "coachA"} for key in paths}
    before["profile"] = {"coachA"}
    for key in ("draft", "template", "privateNote", "aiReview", "stageReview"):
        before[key] = {"coachA"}
    try:
        check("beforeSwitch", before)
        next_relation = connect(clients["coachB"], student, relation)
        after = {key: {"student", "coachB"} for key in paths}
        after["profile"] = {"coachB"}
        for key in (
            "trainingVersion",
            "nutritionVersion",
            "photoOriginal",
            "photoThumbnail",
            "feedbackConversation",
            "feedbackMessages",
        ):
            after[key] = {"student"}
        for key in ("draft", "aiReview", "stageReview"):
            after[key] = set()
        for key in ("template", "privateNote"):
            after[key] = {"coachA"}
        for key in ("privateConversation", "privateMessages"):
            after[key] = {"student", "coachA"}
        check("afterSwitch", after)
        assert data["photoId"] not in {
            item["id"]
            for item in clients["coachB"]
            .get("/api/v1" + paths["photoMetadata"])
            .json()["items"]
        }
        assert (
            student.get("/api/v1/me/profile").json()["basic"]["displayName"]
            == "虚构学员小明"
        )
        assert (
            data["trainingVersionId"]
            not in clients["coachB"].get("/api/v1" + paths["workout"]).text
        )
        assert (
            data["nutritionVersionId"]
            not in clients["coachB"].get("/api/v1" + paths["meal"]).text
        )
        old_chat = coach.get("/api/v1" + paths["privateConversation"]).json()
        assert old_chat["writable"] is False
        assert (
            coach.post(
                "/api/v1" + paths["privateMessages"],
                json={"clientMessageId": str(uuid4()), "body": "不能继续发送"},
            ).status_code
            == 409
        )
        grant_path = f"/api/v1/photos/{data['photoId']}/grants/{next_relation['id']}"
        assert (
            student.put(
                grant_path, headers={"Idempotency-Key": str(uuid4())}
            ).status_code
            == 200
        )
        shared = {
            **after,
            **{
                key: {"student", "coachB"}
                for key in ("photoMetadata", "photoOriginal", "photoThumbnail")
            },
        }
        check("afterPhotoGrant", shared)
        assert data["photoId"] in {
            item["id"]
            for item in clients["coachB"]
            .get("/api/v1" + paths["photoMetadata"])
            .json()["items"]
        }
        assert student.delete(grant_path).status_code == 204
        check("afterPhotoRevoke", after)
        assert data["photoId"] not in {
            item["id"]
            for item in clients["coachB"]
            .get("/api/v1" + paths["photoMetadata"])
            .json()["items"]
        }
        assert (
            student.post(
                f"/api/v1/relationships/{next_relation['id']}/end",
                json={"confirm": True},
            ).status_code
            == 204
        )
        ended = {**after}
        for key in (
            "profile",
            "measurements",
            "goals",
            "progress",
            "workout",
            "meal",
            "avatarMetadata",
            "avatarContent",
            "photoMetadata",
        ):
            ended[key] = {"student"}
        ended["profile"] = set()
        check("afterEnd", ended)
    finally:
        destination = Path(os.environ.get("ACCEPTANCE_EVIDENCE_DIR", str(tmp_path)))
        destination.mkdir(parents=True, exist_ok=True)
        (destination / "permissions-matrix.json").write_text(
            json.dumps(records, ensure_ascii=False, indent=2) + "\n", encoding="utf-8"
        )
