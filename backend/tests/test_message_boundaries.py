from concurrent.futures import ThreadPoolExecutor
from threading import Barrier
from uuid import uuid4

from fastapi.testclient import TestClient
from test_plans import training_case
from test_profiles import HEADERS, account, connect

from app.main import app


def test_concurrent_retries_share_message_and_read_position_never_moves_back():
    student, _, coach, _, relation = training_case()
    conversation = coach.post(
        "/api/v1/conversations", json={"relationshipId": relation["id"]}
    ).json()
    path = f"/api/v1/conversations/{conversation['id']}"
    shared_id = str(uuid4())
    barrier = Barrier(2)

    def send(client_id):
        with TestClient(app, headers=HEADERS, cookies=dict(coach.cookies)) as client:
            barrier.wait()
            return client.post(
                path + "/messages",
                json={"clientMessageId": client_id, "body": "确认训练感受"},
            )

    with ThreadPoolExecutor(max_workers=2) as pool:
        retries = list(pool.map(send, [shared_id, shared_id]))
    assert [result.status_code for result in retries] == [201, 201]
    assert retries[0].json()["id"] == retries[1].json()["id"]
    with ThreadPoolExecutor(max_workers=2) as pool:
        distinct = list(pool.map(send, [str(uuid4()), str(uuid4())]))
    assert sorted(result.json()["seq"] for result in distinct) == [2, 3]
    assert student.put(path + "/read", json={"lastSeq": 3}).status_code == 204
    assert student.put(path + "/read", json={"lastSeq": 1}).status_code == 204
    assert student.get(path).json()["unreadCount"] == 0
    assert student.put(path + "/read", json={"lastSeq": 4}).status_code == 422
    first = student.get(path + "/messages", params={"afterSeq": 0, "limit": 1}).json()
    assert first["hasMore"] is True and first["nextAfterSeq"] == 1
    second = student.get(
        path + "/messages", params={"afterSeq": first["nextAfterSeq"]}
    ).json()
    assert [row["seq"] for row in second["items"]] == [2, 3]


def test_admin_and_unrelated_accounts_cannot_read_or_write_messages():
    student, _, coach, _, relation = training_case()
    conversation = coach.post(
        "/api/v1/conversations", json={"relationshipId": relation["id"]}
    ).json()
    path = f"/api/v1/conversations/{conversation['id']}"
    assert (
        coach.post(
            path + "/messages",
            json={"clientMessageId": str(uuid4()), "body": "仅双方可见的文字"},
        ).status_code
        == 201
    )
    for role, status in (("admin", 403), ("student", 404), ("coach", 404)):
        stranger, _, _ = account(role)
        for response in (
            stranger.get(path),
            stranger.get(path + "/messages"),
            stranger.post(
                path + "/messages",
                json={"clientMessageId": str(uuid4()), "body": "越权"},
            ),
            stranger.put(path + "/read", json={"lastSeq": 1}),
        ):
            assert response.status_code == status
            assert "仅双方可见" not in response.text
        if role != "admin":
            assert stranger.get("/api/v1/conversations").json()["items"] == []
    assert (
        student.get(path + "/messages").json()["items"][0]["body"] == "仅双方可见的文字"
    )


def test_inbox_paginates_by_recent_activity_instead_of_random_identifiers():
    _, _, coach, _, relation = training_case()
    other, _, _ = account()
    second = connect(coach, other)
    conversations = [
        coach.post("/api/v1/conversations", json={"relationshipId": item["id"]}).json()
        for item in (relation, second)
    ]
    ordered = sorted(conversations, key=lambda row: row["id"])
    for conversation in ordered:
        assert (
            coach.post(
                f"/api/v1/conversations/{conversation['id']}/messages",
                json={"clientMessageId": str(uuid4()), "body": "更新会话"},
            ).status_code
            == 201
        )
    first = coach.get("/api/v1/conversations", params={"limit": 1}).json()
    assert first["items"][0]["id"] == ordered[1]["id"]
    remaining = coach.get(
        "/api/v1/conversations", params={"limit": 1, "cursor": first["nextCursor"]}
    ).json()
    assert remaining["items"][0]["id"] == ordered[0]["id"]
    assert remaining["nextCursor"] is None
