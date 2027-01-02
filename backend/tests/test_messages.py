from uuid import uuid4

from test_plans import confirm, today, training_case
from test_profiles import account, connect


def test_private_message_retry_and_read_position_are_per_conversation():
    student, _, coach, _, relation = training_case()
    created = coach.post(
        "/api/v1/conversations", json={"relationshipId": relation["id"]}
    )
    assert created.status_code == 201, created.text
    conversation = created.json()
    identifier = conversation["id"]
    assert (
        student.post(
            "/api/v1/conversations", json={"relationshipId": relation["id"]}
        ).json()["id"]
        == identifier
    )
    path = f"/api/v1/conversations/{identifier}/messages"
    message = {"clientMessageId": str(uuid4()), "body": "今天练完感觉如何？"}
    sent = coach.post(path, json=message)
    assert sent.status_code == 201, sent.text
    assert sent.json()["seq"] == 1
    assert coach.post(path, json=message).json()["id"] == sent.json()["id"]
    assert coach.post(path, json={**message, "body": "另一个意图"}).status_code == 409
    assert (
        coach.post(
            path, json={"clientMessageId": str(uuid4()), "body": "  "}
        ).status_code
        == 422
    )
    unread = student.get("/api/v1/conversations").json()["items"]
    assert next(row for row in unread if row["id"] == identifier)["unreadCount"] == 1
    messages = student.get(path, params={"afterSeq": 0}).json()
    assert [row["body"] for row in messages["items"]] == [message["body"]]
    assert (
        student.put(
            f"/api/v1/conversations/{identifier}/read", json={"lastSeq": 1}
        ).status_code
        == 204
    )
    assert student.get(path, params={"afterSeq": 1}).json()["items"] == []
    assert (
        next(
            row
            for row in student.get("/api/v1/conversations").json()["items"]
            if row["id"] == identifier
        )["unreadCount"]
        == 0
    )


def test_feedback_has_its_own_unread_and_ended_privacy_rules():
    student, _, coach, draft, relation = training_case()
    version = confirm(coach, draft).json()
    log = student.post(
        "/api/v1/workouts",
        json={"slotId": version["workouts"][0]["id"], "performedOn": today()},
        headers={"Idempotency-Key": str(uuid4())},
    ).json()
    private = coach.post(
        "/api/v1/conversations", json={"relationshipId": relation["id"]}
    ).json()
    feedback = coach.post("/api/v1/conversations", json={"workoutLogId": log["id"]})
    assert feedback.status_code == 201, feedback.text
    feedback = feedback.json()
    assert feedback["kind"] == "feedback" and feedback["workoutLogId"] == log["id"]
    for conversation in (private, feedback):
        assert (
            coach.post(
                f"/api/v1/conversations/{conversation['id']}/messages",
                json={"clientMessageId": str(uuid4()), "body": "请核对感受"},
            ).status_code
            == 201
        )
    assert (
        student.put(
            f"/api/v1/conversations/{feedback['id']}/read", json={"lastSeq": 1}
        ).status_code
        == 204
    )
    inbox = student.get("/api/v1/conversations").json()["items"]
    assert (
        next(item for item in inbox if item["id"] == private["id"])["unreadCount"] == 1
    )
    assert (
        next(item for item in inbox if item["id"] == feedback["id"])["unreadCount"] == 0
    )
    assert (
        student.post(
            f"/api/v1/relationships/{relation['id']}/end", json={"confirm": True}
        ).status_code
        == 204
    )
    feedback_path = f"/api/v1/conversations/{feedback['id']}"
    assert student.get(feedback_path).status_code == 200
    assert student.get(feedback_path).json()["writable"] is False
    assert coach.get(feedback_path).status_code == 404
    assert feedback["id"] not in {
        item["id"] for item in coach.get("/api/v1/conversations").json()["items"]
    }
    assert (
        coach.get(f"/api/v1/conversations/{private['id']}").json()["writable"] is False
    )
    assert (
        coach.post(
            f"/api/v1/conversations/{private['id']}/messages",
            json={"clientMessageId": str(uuid4()), "body": "旧页面不能发送"},
        ).status_code
        == 409
    )
    next_coach, _, _ = account("coach")
    connect(next_coach, student)
    assert next_coach.get(feedback_path).status_code == 404
    assert next_coach.get(f"/api/v1/conversations/{private['id']}").status_code == 404
