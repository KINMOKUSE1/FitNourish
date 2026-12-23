from concurrent.futures import ThreadPoolExecutor
from datetime import UTC, datetime, timedelta
from threading import Barrier
from uuid import uuid4

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import text, update
from sqlalchemy.orm import Session

from app.auth import get_engine
from app.main import app
from app.models import Account

HEADERS = {"Origin": "http://127.0.0.1:5173", "X-FitNourish-Request": "web"}


def user(role="coach"):
    client = TestClient(app, headers=HEADERS)
    email = f"{uuid4()}@example.com"
    created = client.post(
        "/api/v1/accounts", json={"email": email, "password": "secret", "role": role}
    )
    assert created.status_code == 201
    assert (
        client.post(
            "/api/v1/sessions",
            json={"email": email, "password": "secret", "remember": False},
        ).status_code
        == 200
    )
    return client, created.json()["id"]


def test_coach_maintains_public_introduction():
    coach, _ = user()
    profile = {"displayName": "林教练", "introduction": "力量训练，自述资质"}
    assert coach.put("/api/v1/me/coach-profile", json=profile).status_code == 200
    assert coach.get("/api/v1/me/coach-profile").json() == profile


def invite(coach):
    coach.put(
        "/api/v1/me/coach-profile",
        json={"displayName": "Lin", "introduction": "Strength coaching"},
    )
    result = coach.post(
        "/api/v1/invitations",
        json={"expiresAt": (datetime.now(UTC) + timedelta(days=1)).isoformat()},
    )
    assert result.status_code == 201
    return result.json()


def test_student_previews_then_accepts_single_use_invitation():
    coach, coach_id = user()
    student, student_id = user("student")
    invitation = invite(coach)
    preview = student.post(
        "/api/v1/invitations/preview", json={"code": invitation["code"]}
    )
    assert preview.status_code == 200
    assert preview.json()["displayName"] == "Lin"
    assert preview.json()["currentRelationshipId"] is None
    accepted = student.post(
        "/api/v1/invitations/accept",
        json={"code": invitation["code"], "expectedRelationshipId": None},
        headers={"Idempotency-Key": str(uuid4())},
    )
    assert accepted.status_code == 201
    assert accepted.json()["coachId"] == coach_id
    assert accepted.json()["studentId"] == student_id
    assert student.get("/api/v1/relationships").json()["items"] == [accepted.json()]


def test_coach_relationship_list_contains_current_student_name():
    coach, _ = user()
    student, _ = user("student")
    invitation = invite(coach)
    accept(student, invitation)
    result = student.patch(
        "/api/v1/me/profile",
        json={"revision": 0, "resumeStep": "basic", "basic": {"displayName": "林然"}},
    )
    assert result.status_code == 200
    rows = coach.get("/api/v1/relationships").json()["items"]
    assert rows[0]["studentDisplayName"] == "林然"
    assert (
        coach.post(
            f"/api/v1/relationships/{rows[0]['id']}/end", json={"confirm": True}
        ).status_code
        == 204
    )
    revision = student.get("/api/v1/me/profile").json()["revision"]
    assert (
        student.patch(
            "/api/v1/me/profile",
            json={"revision": revision, "basic": {"displayName": "结束后的新姓名"}},
        ).status_code
        == 200
    )
    ended = coach.get("/api/v1/relationships").json()["items"][0]
    assert ended["studentDisplayName"] is None


def test_coach_can_end_relationship_only_after_confirmation_and_student_is_notified():
    coach, _ = user()
    student, _ = user("student")
    invitation = invite(coach)
    relation = student.post(
        "/api/v1/invitations/accept",
        json={"code": invitation["code"], "expectedRelationshipId": None},
        headers={"Idempotency-Key": str(uuid4())},
    ).json()
    path = f"/api/v1/relationships/{relation['id']}/end"
    assert coach.post(path, json={"confirm": False}).status_code == 422
    assert coach.post(path, json={"confirm": True}).status_code == 204
    notices = student.get("/api/v1/notifications").json()["items"]
    ended = next(item for item in notices if item["kind"] == "relationship_ended")
    assert ended["relationshipId"] == relation["id"]
    assert student.put(f"/api/v1/notifications/{ended['id']}/read").status_code == 204
    assert all(
        row["endedAt"] is not None
        for row in student.get("/api/v1/relationships").json()["items"]
    )


def accept(student, invitation, expected=None, key=None):
    return student.post(
        "/api/v1/invitations/accept",
        json={"code": invitation["code"], "expectedRelationshipId": expected},
        headers={"Idempotency-Key": key or str(uuid4())},
    )


def test_switch_requires_current_relation_and_cancel_preserves_original():
    old_coach, _ = user()
    new_coach, _ = user()
    student, _ = user("student")
    original = accept(student, invite(old_coach)).json()
    next_invite = invite(new_coach)
    preview = student.post(
        "/api/v1/invitations/preview", json={"code": next_invite["code"]}
    ).json()
    assert preview["currentRelationshipId"] == original["id"]
    assert "照片" in preview["sharingNotice"]
    assert "旧计划" in preview["changeNotice"]
    assert student.get("/api/v1/relationships").json()["items"] == [original]
    stale = accept(student, next_invite)
    assert stale.status_code == 409
    assert stale.json()["code"] == "RELATIONSHIP_CHANGED"
    # A stale confirmation must not consume the invitation or end the old relation.
    assert (
        student.post(
            "/api/v1/invitations/preview", json={"code": next_invite["code"]}
        ).status_code
        == 200
    )
    switched = accept(student, next_invite, original["id"])
    assert switched.status_code == 201
    history = student.get("/api/v1/relationships").json()["items"]
    assert [row["id"] for row in history if row["endedAt"] is None] == [
        switched.json()["id"]
    ]
    assert (
        next(row for row in history if row["id"] == original["id"])["endedBy"]
        == original["studentId"]
    )
    assert any(
        row["kind"] == "relationship_ended"
        for row in old_coach.get("/api/v1/notifications").json()["items"]
    )


def test_accept_retries_reuse_same_resource_but_key_cannot_change_content():
    coach, _ = user()
    student, _ = user("student")
    invitation = invite(coach)
    key = str(uuid4())
    first = accept(student, invitation, key=key)
    assert first.status_code == 201
    assert accept(student, invitation, key=key).json() == first.json()
    assert accept(student, invitation).json()["code"] == "INVITATION_INVALID"
    assert accept(student, invite(coach), key=key).json()["code"] == "KEY_REUSED"
    assert len(student.get("/api/v1/relationships").json()["items"]) == 1
    assert len(student.get("/api/v1/notifications").json()["items"]) == 1
    assert (
        student.post(
            f"/api/v1/relationships/{first.json()['id']}/end", json={"confirm": True}
        ).status_code
        == 204
    )
    assert accept(student, invitation, key=key).json()["code"] == "RELATIONSHIP_CHANGED"


@pytest.mark.parametrize("invalid_kind", ["revoked", "expired", "consumed"])
def test_invalid_invitation_keeps_existing_relationship(invalid_kind, monkeypatch):
    coach, _ = user()
    old_coach, _ = user()
    student, _ = user("student")
    original = accept(student, invite(old_coach)).json()
    invitation = invite(coach)
    if invalid_kind == "revoked":
        assert (
            coach.delete(f"/api/v1/invitations/{invitation['id']}").status_code == 204
        )
    elif invalid_kind == "consumed":
        other, _ = user("student")
        assert accept(other, invitation).status_code == 201
    else:
        from app.relations import service

        class FutureDatetime(datetime):
            @classmethod
            def now(cls, tz=None):
                return datetime.now(UTC) + timedelta(days=2)

        monkeypatch.setattr(service, "datetime", FutureDatetime)
    result = accept(student, invitation, original["id"])
    assert result.status_code == 409
    assert result.json()["code"] == "INVITATION_INVALID"
    assert student.get("/api/v1/relationships").json()["items"] == [original]


def test_independent_students_race_to_consume_one_invitation():
    coach, _ = user()
    old_coach, _ = user()
    students = [user("student")[0], user("student")[0]]
    originals = [accept(student, invite(old_coach)).json() for student in students]
    invitation = invite(coach)
    barrier = Barrier(2)

    def compete(index):
        barrier.wait(timeout=10)
        return accept(students[index], invitation, originals[index]["id"])

    with ThreadPoolExecutor(max_workers=2) as pool:
        results = list(pool.map(compete, [0, 1]))
    assert sorted(result.status_code for result in results) == [201, 409]
    loser = next(
        index for index, result in enumerate(results) if result.status_code == 409
    )
    assert students[loser].get("/api/v1/relationships").json()["items"] == [
        originals[loser]
    ]
    assert len(coach.get("/api/v1/relationships").json()["items"]) == 1


def test_independent_sessions_cannot_create_two_current_coaches_for_same_student():
    coach, _ = user()
    student, _ = user("student")
    second_session = TestClient(app, headers=HEADERS)
    assert (
        second_session.post(
            "/api/v1/sessions",
            json={
                "email": student.get("/api/v1/me").json()["email"],
                "password": "secret",
                "remember": False,
            },
        ).status_code
        == 200
    )
    invitations = [invite(coach), invite(coach)]
    barrier = Barrier(2)

    def compete(index):
        barrier.wait(timeout=10)
        return accept([student, second_session][index], invitations[index])

    with ThreadPoolExecutor(max_workers=2) as pool:
        results = list(pool.map(compete, [0, 1]))
    assert sorted(result.status_code for result in results) == [201, 409]
    assert len(student.get("/api/v1/relationships").json()["items"]) == 1


def test_concurrent_idempotent_accept_has_one_result_and_notification():
    coach, _ = user()
    first, _ = user("student")
    second = TestClient(app, headers=HEADERS)
    assert (
        second.post(
            "/api/v1/sessions",
            json={
                "email": first.get("/api/v1/me").json()["email"],
                "password": "secret",
                "remember": False,
            },
        ).status_code
        == 200
    )
    invitation = invite(coach)
    key = str(uuid4())
    barrier = Barrier(2)

    def compete(client):
        barrier.wait(timeout=10)
        return accept(client, invitation, key=key)

    with ThreadPoolExecutor(max_workers=2) as pool:
        results = list(pool.map(compete, [first, second]))
    assert [result.status_code for result in results] == [201, 201]
    assert results[0].json() == results[1].json()
    assert len(first.get("/api/v1/notifications").json()["items"]) == 1


def test_coach_end_and_student_switch_share_student_lock_without_deadlock():
    old_coach, _ = user()
    new_coach, _ = user()
    student, _ = user("student")
    original = accept(student, invite(old_coach)).json()
    invitation = invite(new_coach)
    barrier = Barrier(2)

    def end():
        barrier.wait(timeout=10)
        return old_coach.post(
            f"/api/v1/relationships/{original['id']}/end", json={"confirm": True}
        )

    def switch():
        barrier.wait(timeout=10)
        return accept(student, invitation, original["id"])

    with ThreadPoolExecutor(max_workers=2) as pool:
        end_job = pool.submit(end)
        switch_job = pool.submit(switch)
        ended, switched = end_job.result(timeout=15), switch_job.result(timeout=15)
    assert ended.status_code == 204
    assert switched.status_code in (201, 409)
    current = [
        row
        for row in student.get("/api/v1/relationships").json()["items"]
        if row["endedAt"] is None
    ]
    assert len(current) == (1 if switched.status_code == 201 else 0)


def test_invite_list_cursor_is_scoped_stable_and_rejects_malformed_positions():
    coach, _ = user()
    invitations = [invite(coach) for _ in range(3)]
    seen = []
    cursor = None
    for _ in range(3):
        response = coach.get(
            "/api/v1/invitations",
            params={"limit": 1, **({"cursor": cursor} if cursor else {})},
        )
        assert response.status_code == 200
        seen.extend(row["id"] for row in response.json()["items"])
        cursor = response.json()["nextCursor"]
    assert cursor is None
    assert sorted(seen) == sorted(row["id"] for row in invitations)
    assert coach.get("/api/v1/invitations?cursor=garbage").status_code == 422


@pytest.mark.parametrize("value", [False, 1, "true", None])
def test_ending_requires_explicit_boolean_confirmation(value):
    coach, _ = user()
    student, _ = user("student")
    relation = accept(student, invite(coach)).json()
    assert (
        student.post(
            f"/api/v1/relationships/{relation['id']}/end", json={"confirm": value}
        ).status_code
        == 422
    )
    assert student.get("/api/v1/relationships").json()["items"] == [relation]


def test_student_end_is_idempotent_and_rebinding_creates_fresh_relation():
    coach, _ = user()
    student, _ = user("student")
    original = accept(student, invite(coach)).json()
    path = f"/api/v1/relationships/{original['id']}/end"
    assert student.post(path, json={"confirm": True}).status_code == 204
    assert student.post(path, json={"confirm": True}).status_code == 204
    ended_notices = [
        row
        for row in coach.get("/api/v1/notifications").json()["items"]
        if row["kind"] == "relationship_ended"
    ]
    assert len(ended_notices) == 1
    new = accept(student, invite(coach))
    assert new.status_code == 201
    assert new.json()["id"] != original["id"]


def test_only_issuer_can_manage_invite_and_raw_code_is_never_listed():
    coach, _ = user()
    other, _ = user()
    invitation = invite(coach)
    assert other.delete(f"/api/v1/invitations/{invitation['id']}").status_code == 404
    listed = coach.get("/api/v1/invitations").json()
    assert "code" not in listed["items"][0]
    assert invitation["code"] not in str(listed)
    assert other.get("/api/v1/invitations").json()["items"] == []
    assert coach.delete(f"/api/v1/invitations/{invitation['id']}").status_code == 204
    assert coach.delete(f"/api/v1/invitations/{invitation['id']}").status_code == 204


def test_private_relationships_notifications_and_admin_status_are_isolated():
    coach, _ = user()
    student, _ = user("student")
    outsider, _ = user("student")
    admin, admin_id = user("student")
    # Private setup only: #49 bootstrap is deliberately independent of this task.
    with Session(get_engine()) as db:
        db.execute(update(Account).where(Account.id == admin_id).values(role="admin"))
        db.commit()
    relation = accept(student, invite(coach)).json()
    assert outsider.get("/api/v1/relationships").json()["items"] == []
    assert outsider.get("/api/v1/notifications").json()["items"] == []
    assert (
        outsider.post(
            f"/api/v1/relationships/{relation['id']}/end", json={"confirm": True}
        ).status_code
        == 404
    )
    notice = student.get("/api/v1/notifications").json()["items"][0]
    assert outsider.put(f"/api/v1/notifications/{notice['id']}/read").status_code == 404
    assert coach.get("/api/v1/admin/relationships").status_code == 403
    found = []
    cursor = None
    while True:
        response = admin.get(
            "/api/v1/admin/relationships",
            params={"limit": 100, **({"cursor": cursor} if cursor else {})},
        )
        assert response.status_code == 200
        found.extend(response.json()["items"])
        cursor = response.json()["nextCursor"]
        if not cursor:
            break
    assert relation in found


@pytest.mark.parametrize("state,expected", [("disabled", 401), ("temporary", 403)])
def test_strict_identity_guards_all_relation_operations(state, expected):
    coach, coach_id = user()
    student, student_id = user("student")
    invitation = invite(coach)
    relation = accept(student, invitation).json()
    notice_id = student.get("/api/v1/notifications").json()["items"][0]["id"]
    with Session(get_engine()) as db:
        values = (
            {"disabled_at": datetime.now(UTC)}
            if state == "disabled"
            else {"must_change_password": True}
        )
        db.execute(
            update(Account)
            .where(Account.id.in_([coach_id, student_id]))
            .values(**values)
        )
        db.commit()
    cases = [
        (coach, "GET", "/me/coach-profile", None),
        (
            coach,
            "PUT",
            "/me/coach-profile",
            {"displayName": "Lin", "introduction": "hello"},
        ),
        (coach, "GET", "/invitations", None),
        (
            coach,
            "POST",
            "/invitations",
            {"expiresAt": (datetime.now(UTC) + timedelta(days=1)).isoformat()},
        ),
        (coach, "DELETE", f"/invitations/{invitation['id']}", None),
        (student, "POST", "/invitations/preview", {"code": invitation["code"]}),
        (
            student,
            "POST",
            "/invitations/accept",
            {"code": invitation["code"], "expectedRelationshipId": relation["id"]},
        ),
        (student, "POST", f"/relationships/{relation['id']}/end", {"confirm": True}),
        (student, "GET", "/relationships", None),
        (student, "GET", "/notifications", None),
        (student, "PUT", f"/notifications/{notice_id}/read", None),
        (student, "GET", "/admin/relationships", None),
    ]
    for client, method, path, body in cases:
        response = client.request(
            method,
            f"/api/v1{path}",
            json=body,
            headers={"Idempotency-Key": str(uuid4())},
        )
        assert response.status_code == expected, (method, path, response.text)


def test_notification_failure_rolls_back_invite_consumption_and_original_relationship():
    coach, _ = user()
    old_coach, _ = user()
    student, student_id = user("student")
    original = accept(student, invite(old_coach)).json()
    invitation = invite(coach)
    # Inject a database-boundary failure; all observations remain public HTTP.
    constraint = f"reject_notice_{uuid4().hex}"
    with get_engine().begin() as connection:
        connection.execute(
            text(
                f"ALTER TABLE notifications ADD CONSTRAINT {constraint} "
                f"CHECK (recipient_id <> '{student_id}'::uuid) NOT VALID"
            )
        )
    try:
        failing_client = TestClient(app, headers=HEADERS, raise_server_exceptions=False)
        failing_client.cookies.update(student.cookies)
        assert accept(failing_client, invitation, original["id"]).status_code == 500
        assert student.get("/api/v1/relationships").json()["items"] == [original]
        assert (
            student.post(
                "/api/v1/invitations/preview", json={"code": invitation["code"]}
            ).status_code
            == 200
        )
        assert len(student.get("/api/v1/notifications").json()["items"]) == 1
    finally:
        with get_engine().begin() as connection:
            connection.execute(
                text(f"ALTER TABLE notifications DROP CONSTRAINT {constraint}")
            )
    assert accept(student, invitation, original["id"]).status_code == 201


def test_role_guards_anonymous_access_and_required_confirmation_basis():
    coach, _ = user()
    student, _ = user("student")
    invitation = invite(coach)
    assert (
        student.post(
            "/api/v1/invitations", json={"expiresAt": invitation["expiresAt"]}
        ).status_code
        == 403
    )
    assert (
        coach.post(
            "/api/v1/invitations/preview", json={"code": invitation["code"]}
        ).status_code
        == 403
    )
    assert accept(coach, invitation).status_code == 403
    with TestClient(app, headers=HEADERS) as anonymous:
        assert anonymous.get("/api/v1/relationships").status_code == 401
        assert (
            anonymous.post(
                "/api/v1/invitations/preview", json={"code": invitation["code"]}
            ).status_code
            == 401
        )
    assert (
        student.post(
            "/api/v1/invitations/accept",
            json={"code": invitation["code"]},
            headers={"Idempotency-Key": str(uuid4())},
        ).status_code
        == 422
    )
    assert (
        student.post(
            "/api/v1/invitations/accept",
            json={"code": invitation["code"], "expectedRelationshipId": None},
        ).status_code
        == 422
    )
    assert student.get("/api/v1/relationships").json()["items"] == []


def test_disabled_inviter_cannot_establish_new_relationship():
    coach, coach_id = user()
    student, _ = user("student")
    invitation = invite(coach)
    with Session(get_engine()) as db:
        db.execute(
            update(Account)
            .where(Account.id == coach_id)
            .values(disabled_at=datetime.now(UTC))
        )
        db.commit()
    assert accept(student, invitation).json()["code"] == "INVITATION_INVALID"
    assert student.get("/api/v1/relationships").json()["items"] == []
