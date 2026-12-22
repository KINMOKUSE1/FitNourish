import os
import subprocess
import sys
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from time import monotonic, sleep
from uuid import uuid4

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, text

from app.main import app

HEADERS = {"Origin": "http://127.0.0.1:5173", "X-FitNourish-Request": "web"}
PASSWORD = "Owner-chosen-password49!"


def bootstrap(email):
    return subprocess.run(
        [
            sys.executable,
            "-m",
            "app.bootstrap_admin",
            "--email",
            email,
            "--password-stdin",
        ],
        cwd=Path(__file__).parents[1],
        input=f"{PASSWORD}\n{PASSWORD}\n",
        text=True,
        capture_output=True,
        env=os.environ.copy(),
        timeout=30,
    )


def login(client, email, password=PASSWORD):
    return client.post(
        "/api/v1/sessions",
        json={"email": email, "password": password, "remember": False},
    )


def test_local_command_creates_admin_without_exposing_or_overwriting_password():
    email = f"admin-{uuid4()}@example.com"
    result = bootstrap(email)
    assert result.returncode == 0, result.stderr
    assert PASSWORD not in result.stdout + result.stderr
    with TestClient(app, headers=HEADERS) as client:
        identity = login(client, email)
        assert identity.status_code == 200
        assert identity.json()["role"] == "admin"
        assert identity.json()["mustChangePassword"] is False
    repeated = bootstrap(email)
    assert repeated.returncode != 0
    assert "already exists" in repeated.stderr
    assert PASSWORD not in repeated.stdout + repeated.stderr


@pytest.fixture(scope="module")
def admin_email():
    email = f"owner-{uuid4()}@example.com"
    result = bootstrap(email)
    assert result.returncode == 0, result.stderr
    return email


@pytest.fixture
def admin(admin_email):
    with TestClient(app, headers=HEADERS) as client:
        assert login(client, admin_email).status_code == 200
        yield client


def register(client, role="student", email=None):
    email = email or f"member-{uuid4()}@example.com"
    result = client.post(
        "/api/v1/accounts", json={"email": email, "password": PASSWORD, "role": role}
    )
    assert result.status_code == 201
    return result.json()


def test_admin_lists_account_metadata_with_stable_pagination_and_filters(admin):
    prefix = f"find-{uuid4()}"
    with TestClient(app, headers=HEADERS) as member:
        first = register(member, email=f"{prefix}-one@example.com")
        second = register(member, email=f"{prefix}-two@example.com")
        register(member, role="coach", email=f"{prefix}-coach@example.com")
    params = {"q": prefix, "role": "student", "status": "active", "limit": 1}
    page = admin.get("/api/v1/admin/accounts", params=params)
    assert page.status_code == 200
    data = page.json()
    assert len(data["items"]) == 1
    assert set(data["items"][0]) == {
        "id",
        "email",
        "role",
        "disabledAt",
        "mustChangePassword",
        "createdAt",
    }
    assert data["nextCursor"] is not None
    next_page = admin.get(
        "/api/v1/admin/accounts", params={**params, "cursor": data["nextCursor"]}
    ).json()
    assert {data["items"][0]["id"], next_page["items"][0]["id"]} == {
        first["id"],
        second["id"],
    }
    assert next_page["nextCursor"] is None
    assert PASSWORD not in page.text


def test_disable_revokes_all_sessions_and_restore_requires_fresh_login(admin):
    with (
        TestClient(app, headers=HEADERS) as first,
        TestClient(app, headers=HEADERS) as other,
    ):
        member = register(first)
        assert login(first, member["email"]).status_code == 200
        assert login(other, member["email"]).status_code == 200
        old_cookie = first.cookies.get("fn_session")
        assert old_cookie is not None
        path = f"/api/v1/admin/accounts/{member['id']}/status"
        disabled = admin.patch(path, json={"disabled": True})
        assert disabled.status_code == 200
        assert disabled.json()["disabledAt"] is not None
        assert first.get("/api/v1/me").status_code == 401
        assert other.get("/api/v1/me").status_code == 401
        assert login(first, member["email"]).status_code == 401
        restored = admin.patch(path, json={"disabled": False})
        assert restored.status_code == 200
        assert restored.json()["disabledAt"] is None
        first.cookies.set("fn_session", old_cookie)
        assert first.get("/api/v1/me").status_code == 401
        assert other.get("/api/v1/me").status_code == 401
        assert login(first, member["email"]).status_code == 200


def test_reset_only_returns_temporary_credential_once_and_revokes_existing_sessions(
    admin,
):
    with (
        TestClient(app, headers=HEADERS) as member,
        TestClient(app, headers=HEADERS) as other,
    ):
        account = register(member)
        assert login(member, account["email"]).status_code == 200
        assert login(other, account["email"]).status_code == 200
        response = admin.post(f"/api/v1/admin/accounts/{account['id']}/password-reset")
        assert response.status_code == 200
        assert set(response.json()) == {"temporaryCredential"}
        temporary = response.json()["temporaryCredential"]
        assert len(temporary) >= 24
        assert response.headers["cache-control"] == "no-store"
        assert member.get("/api/v1/me").status_code == 401
        assert other.get("/api/v1/me").status_code == 401
        assert login(member, account["email"]).status_code == 401
        identity = login(member, account["email"], temporary)
        assert identity.status_code == 200
        assert identity.json()["mustChangePassword"] is True
        listing = admin.get("/api/v1/admin/accounts", params={"q": account["email"]})
        assert temporary not in listing.text
        assert listing.json()["items"][0]["mustChangePassword"] is True
        assert (
            member.put(
                "/api/v1/me/password",
                json={
                    "currentPassword": temporary,
                    "newPassword": "New-account-password49!",
                },
            ).status_code
            == 204
        )
        assert login(member, account["email"], temporary).status_code == 401
        assert (
            login(member, account["email"], "New-account-password49!").json()[
                "mustChangePassword"
            ]
            is False
        )


def test_temporary_credential_cannot_be_kept_as_the_new_password(admin):
    with TestClient(app, headers=HEADERS) as member:
        account = register(member)
        temporary = admin.post(
            f"/api/v1/admin/accounts/{account['id']}/password-reset"
        ).json()["temporaryCredential"]
        assert login(member, account["email"], temporary).status_code == 200
        refused = member.put(
            "/api/v1/me/password",
            json={"currentPassword": temporary, "newPassword": temporary},
        )
        assert refused.status_code == 422
        assert refused.json()["code"] == "PASSWORD_UNCHANGED"
        assert temporary not in refused.text
        assert member.get("/api/v1/me").json()["mustChangePassword"] is True


@pytest.mark.parametrize("role", ["student", "coach"])
def test_non_admin_and_anonymous_cannot_manage_accounts(role):
    with TestClient(app, headers=HEADERS) as client:
        account = register(client, role=role)
        operations = [
            ("GET", "/api/v1/admin/accounts", None),
            (
                "PATCH",
                f"/api/v1/admin/accounts/{account['id']}/status",
                {"disabled": True},
            ),
            ("POST", f"/api/v1/admin/accounts/{account['id']}/password-reset", None),
        ]
        for method, path, body in operations:
            assert client.request(method, path, json=body).status_code == 401
        assert login(client, account["email"]).status_code == 200
        for method, path, body in operations:
            refused = client.request(method, path, json=body)
            assert refused.status_code == 403
            assert refused.json()["code"] == "FORBIDDEN"


def test_temporary_admin_credentials_only_allow_identity_password_and_logout(admin):
    email = f"restricted-admin-{uuid4()}@example.com"
    assert bootstrap(email).returncode == 0
    target = admin.get("/api/v1/admin/accounts", params={"q": email}).json()["items"][0]
    temporary = admin.post(
        f"/api/v1/admin/accounts/{target['id']}/password-reset"
    ).json()["temporaryCredential"]
    with TestClient(app, headers=HEADERS) as restricted:
        assert login(restricted, email, temporary).json()["mustChangePassword"] is True
        assert restricted.get("/api/v1/me").status_code == 200
        for method, path, body in [
            ("GET", "/api/v1/admin/accounts", None),
            (
                "PATCH",
                f"/api/v1/admin/accounts/{target['id']}/status",
                {"disabled": False},
            ),
            ("POST", f"/api/v1/admin/accounts/{target['id']}/password-reset", None),
        ]:
            response = restricted.request(method, path, json=body)
            assert response.status_code == 403
            assert response.json()["code"] == "PASSWORD_CHANGE_REQUIRED"
        assert restricted.delete("/api/v1/sessions/current").status_code == 204


def test_admin_actions_validate_input_missing_targets_and_csrf(admin, admin_email):
    assert (
        admin.get("/api/v1/admin/accounts", params={"cursor": "broken"}).status_code
        == 422
    )
    assert admin.get("/api/v1/admin/accounts", params={"limit": 101}).status_code == 422
    missing = f"/api/v1/admin/accounts/{uuid4()}"
    assert admin.patch(f"{missing}/status", json={"disabled": True}).status_code == 404
    assert admin.post(f"{missing}/password-reset").status_code == 404
    self_id = admin.get("/api/v1/me").json()["id"]
    assert (
        admin.patch(
            f"/api/v1/admin/accounts/{self_id}/status", json={"disabled": True}
        ).json()["code"]
        == "CANNOT_DISABLE_SELF"
    )
    assert (
        admin.patch(
            f"/api/v1/admin/accounts/{self_id}/status", json={"disabled": "false"}
        ).status_code
        == 422
    )
    assert (
        admin.post(
            f"/api/v1/admin/accounts/{self_id}/password-reset",
            headers={"Origin": "https://other.example"},
        ).status_code
        == 403
    )
    assert login(admin, admin_email).status_code == 200


def test_concurrent_admins_managing_each_other_finish_and_recheck_revocation(
    admin_email,
):
    second_email = f"concurrent-admin-{uuid4()}@example.com"
    assert bootstrap(second_email).returncode == 0
    engine = create_engine(os.environ["TEST_DATABASE_URL"], hide_parameters=True)
    with (
        TestClient(app, headers=HEADERS, raise_server_exceptions=False) as first,
        TestClient(app, headers=HEADERS, raise_server_exceptions=False) as second,
        engine.connect() as first_lock,
        engine.connect() as second_lock,
        engine.connect().execution_options(isolation_level="AUTOCOMMIT") as observer,
        ThreadPoolExecutor(max_workers=2) as pool,
    ):
        first_id = login(first, admin_email).json()["id"]
        second_id = login(second, second_email).json()["id"]
        # Release the lower UUID first so the schedule also works for
        # implementations that acquire both account locks in UUID order.
        if first_id > second_id:
            first, second = second, first
            first_id, second_id = second_id, first_id
        first_lock.execute(
            text("SELECT id FROM accounts WHERE id=:id FOR UPDATE"), {"id": first_id}
        )
        second_lock.execute(
            text("SELECT id FROM accounts WHERE id=:id FOR UPDATE"), {"id": second_id}
        )

        def waiting_requests():
            return (
                observer.execute(
                    text("""
                SELECT wait_event FROM pg_stat_activity
                WHERE datname=current_database() AND wait_event_type='Lock'
            """)
                )
                .scalars()
                .all()
            )

        def wait_for(predicate):
            deadline = monotonic() + 5
            while not predicate():
                assert monotonic() < deadline, (
                    "Concurrent requests did not reach the scheduled locks"
                )
                sleep(0.02)

        # Only schedule competing HTTP requests with external row locks. All
        # outcomes are checked through HTTP, without mocking application code.
        try:
            second_request = pool.submit(
                second.patch,
                f"/api/v1/admin/accounts/{first_id}/status",
                json={"disabled": True},
            )
            wait_for(lambda: len(waiting_requests()) == 1)
            first_request = pool.submit(
                first.patch,
                f"/api/v1/admin/accounts/{second_id}/status",
                json={"disabled": True},
            )
            wait_for(lambda: len(waiting_requests()) == 2)
            released_pid = first_lock.scalar(text("SELECT pg_backend_pid()"))
            first_lock.commit()
            # Wait until both requests have advanced beyond the released
            # connection. PostgreSQL may expose tuple or transaction waits.
            wait_for(
                lambda: (
                    len(waiting_requests()) == 2
                    and not observer.scalar(
                        text(
                            "SELECT EXISTS (SELECT 1 FROM pg_stat_activity "
                            "WHERE datname=current_database() AND "
                            ":released_pid = ANY(pg_blocking_pids(pid)))"
                        ),
                        {"released_pid": released_pid},
                    )
                )
            )
        finally:
            first_lock.rollback()
            second_lock.commit()
        statuses = sorted(
            [
                first_request.result(timeout=10).status_code,
                second_request.result(timeout=10).status_code,
            ]
        )
        assert statuses == [200, 401]
        assert sorted(
            [first.get("/api/v1/me").status_code, second.get("/api/v1/me").status_code]
        ) == [200, 401]
    engine.dispose()
