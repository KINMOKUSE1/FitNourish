from uuid import uuid4

import pytest
from fastapi.testclient import TestClient

from app.main import app

HEADERS = {"Origin": "http://127.0.0.1:5173", "X-FitNourish-Request": "web"}


def test_coach_can_register_login_and_restore_identity():
    email = f"coach-{uuid4()}@example.com"
    with TestClient(app, base_url="http://127.0.0.1:8000", headers=HEADERS) as client:
        created = client.post(
            "/api/v1/accounts",
            json={"email": email, "password": "a valid password", "role": "coach"},
        )
        assert created.status_code == 201
        identity = created.json()
        assert identity == {
            "id": identity["id"],
            "email": email,
            "role": "coach",
            "mustChangePassword": False,
        }
        login = client.post(
            "/api/v1/sessions",
            json={"email": email, "password": "a valid password", "remember": False},
        )
        assert login.status_code == 200
        assert login.json() == identity
        assert client.get("/api/v1/me").json() == identity


def test_duplicate_email_is_rejected_case_insensitively():
    email = f"student-{uuid4()}@example.com"
    with TestClient(app, headers=HEADERS) as client:
        payload = {"email": email, "password": "a valid password", "role": "student"}
        assert client.post("/api/v1/accounts", json=payload).status_code == 201
        response = client.post(
            "/api/v1/accounts", json={**payload, "email": email.upper()}
        )
        assert response.status_code == 409
        assert response.json()["code"] == "EMAIL_TAKEN"


def test_logout_is_idempotent_and_replayed_cookie_is_rejected():
    email = f"logout-{uuid4()}@example.com"
    with TestClient(app, base_url="http://127.0.0.1:8000", headers=HEADERS) as client:
        client.post(
            "/api/v1/accounts",
            json={"email": email, "password": "secret", "role": "student"},
        )
        client.post(
            "/api/v1/sessions",
            json={"email": email, "password": "secret", "remember": True},
        )
        cookie = client.cookies.get("fn_session")
        assert cookie is not None
        response = client.delete("/api/v1/sessions/current")
        assert response.status_code == 204
        assert response.content == b""
        assert client.delete("/api/v1/sessions/current").status_code == 204
        client.cookies.set("fn_session", cookie)
        replay = client.get("/api/v1/me")
        assert replay.status_code == 401
        assert replay.json()["code"] == "SESSION_EXPIRED"


def test_password_change_revokes_all_sessions_and_requires_new_password():
    email = f"change-{uuid4()}@example.com"
    with (
        TestClient(app, base_url="http://127.0.0.1:8000", headers=HEADERS) as first,
        TestClient(app, base_url="http://127.0.0.1:8000", headers=HEADERS) as second,
    ):
        first.post(
            "/api/v1/accounts",
            json={"email": email, "password": "old password", "role": "student"},
        )
        credentials = {"email": email, "password": "old password", "remember": False}
        first.post("/api/v1/sessions", json=credentials)
        second.post("/api/v1/sessions", json=credentials)
        old_cookie = first.cookies.get("fn_session")
        assert old_cookie is not None
        assert (
            first.put(
                "/api/v1/me/password",
                json={"currentPassword": "old password", "newPassword": "new password"},
            ).status_code
            == 204
        )
        first.cookies.set("fn_session", old_cookie)
        assert first.get("/api/v1/me").status_code == 401
        assert second.get("/api/v1/me").status_code == 401
        assert first.post("/api/v1/sessions", json=credentials).status_code == 401
        assert (
            first.post(
                "/api/v1/sessions", json={**credentials, "password": "new password"}
            ).status_code
            == 200
        )


def test_write_requires_trusted_origin_and_request_intent():
    with TestClient(app) as client:
        response = client.post(
            "/api/v1/accounts",
            json={"email": "csrf@example.com", "password": "secret", "role": "student"},
        )
        assert response.status_code == 403
        assert response.json()["code"] == "CSRF_REJECTED"
        assert (
            client.delete(
                "/api/v1/sessions/current",
                headers={**HEADERS, "Origin": "https://evil.example"},
            ).status_code
            == 403
        )
        assert (
            client.delete(
                "/api/v1/sessions/current", headers={"Origin": HEADERS["Origin"]}
            ).status_code
            == 403
        )
        assert client.get("/api/v1/me").headers["cache-control"] == "no-store"


def test_role_tampering_and_invalid_input_return_safe_field_errors():
    with TestClient(app, headers=HEADERS) as client:
        for role in ["admin", "owner", "STUDENT"]:
            response = client.post(
                "/api/v1/accounts",
                json={"email": "invalid", "password": "private-secret", "role": role},
            )
            assert response.status_code == 422
            assert response.json()["code"] == "MALFORMED_REQUEST"
            assert "private-secret" not in response.text
            assert "email" in response.json()["fields"]
        response = client.post(
            "/api/v1/sessions",
            json={
                "email": "x@example.com",
                "password": "private-secret",
                "remember": False,
                "role": "admin",
            },
        )
        assert response.status_code == 422
        assert "private-secret" not in response.text


@pytest.mark.parametrize("role", ["admin", "owner", "STUDENT"])
def test_valid_email_cannot_register_non_public_role(role):
    with TestClient(app, headers=HEADERS) as client:
        response = client.post(
            "/api/v1/accounts",
            json={
                "email": f"role-{uuid4()}@example.com",
                "password": "secret",
                "role": role,
            },
        )
        assert response.status_code == 422
        assert "role" in response.json()["fields"]


def test_signup_rejects_extra_fields():
    with TestClient(app, headers=HEADERS) as client:
        response = client.post(
            "/api/v1/accounts",
            json={
                "email": f"extra-{uuid4()}@example.com",
                "password": "secret",
                "role": "student",
                "mustChangePassword": False,
            },
        )
        assert response.status_code == 422
        assert "mustChangePassword" in response.json()["fields"]


@pytest.mark.parametrize("remember", [False, True])
@pytest.mark.parametrize("role", ["coach", "student"])
def test_role_is_fixed_and_cookie_persistence_matches_remember(role, remember):
    email = f"cookie-{uuid4()}@example.com"
    with TestClient(app, base_url="http://127.0.0.1:8000", headers=HEADERS) as client:
        assert (
            client.post(
                "/api/v1/accounts",
                json={"email": email, "password": "secret", "role": role},
            ).status_code
            == 201
        )
        payload = {"email": email, "password": "secret", "remember": remember}
        bad = client.post("/api/v1/sessions", json={**payload, "password": "wrong"})
        assert bad.status_code == 401
        assert bad.json()["code"] == "INVALID_CREDENTIALS"
        assert "set-cookie" not in bad.headers
        response = client.post("/api/v1/sessions", json=payload)
        assert response.status_code == 200
        cookie = response.headers["set-cookie"].lower()
        assert "httponly" in cookie and "samesite=lax" in cookie
        assert ("max-age=" in cookie) is remember
        assert client.get("/api/v1/me").json()["role"] == role
        tamper = client.patch("/api/v1/me", json={"role": "admin"})
        assert tamper.status_code == 405
        assert client.get("/api/v1/me").json()["role"] == role


def test_invalid_password_change_preserves_existing_sessions():
    email = f"wrong-current-{uuid4()}@example.com"
    with TestClient(app, base_url="http://127.0.0.1:8000", headers=HEADERS) as client:
        client.post(
            "/api/v1/accounts",
            json={"email": email, "password": "secret", "role": "coach"},
        )
        client.post(
            "/api/v1/sessions",
            json={"email": email, "password": "secret", "remember": False},
        )
        response = client.put(
            "/api/v1/me/password",
            json={"currentPassword": "wrong", "newPassword": "new"},
        )
        assert response.status_code == 422
        assert response.json()["code"] == "INVALID_PASSWORD"
        assert client.get("/api/v1/me").status_code == 200


def test_anonymous_or_forged_session_cannot_read_identity_or_change_password():
    with TestClient(app, headers=HEADERS) as client:
        for token in [None, "forged-session"]:
            if token:
                client.cookies.set("fn_session", token)
            assert client.get("/api/v1/me").status_code == 401
            response = client.put(
                "/api/v1/me/password", json={"currentPassword": "x", "newPassword": "y"}
            )
            assert response.status_code == 401
            assert response.json()["code"] == "SESSION_EXPIRED"


def test_api_does_not_allow_credentialed_cross_origin_access():
    with TestClient(app) as client:
        response = client.options(
            "/api/v1/sessions",
            headers={
                "Origin": HEADERS["Origin"],
                "Access-Control-Request-Method": "POST",
            },
        )
        assert "access-control-allow-origin" not in response.headers
        assert "access-control-allow-credentials" not in response.headers


def test_openapi_documents_write_intent_cookie_and_empty_success():
    with TestClient(app) as client:
        paths = client.get("/openapi.json").json()["paths"]
    login = paths["/api/v1/sessions"]["post"]
    assert "Set-Cookie" in login["responses"]["200"]["headers"]
    assert any(
        p["name"] == "X-FitNourish-Request" and p["required"]
        for p in login["parameters"]
    )
    assert paths["/api/v1/me"]["get"]["security"] == [{"session": []}]
    assert paths["/api/v1/sessions/current"]["delete"]["security"] == []
    assert "content" not in paths["/api/v1/me/password"]["put"]["responses"]["204"]


def test_https_login_sets_secure_cookie():
    email = f"https-{uuid4()}@example.com"
    with TestClient(app, base_url="https://127.0.0.1:8000", headers=HEADERS) as client:
        client.post(
            "/api/v1/accounts",
            json={"email": email, "password": "secret", "role": "student"},
        )
        response = client.post(
            "/api/v1/sessions",
            json={"email": email, "password": "secret", "remember": True},
        )
        assert "secure" in response.headers["set-cookie"].lower()


def test_expired_server_session_is_rejected_even_when_cookie_is_replayed(monkeypatch):
    from datetime import UTC, datetime, timedelta

    from app import auth as main

    email = f"expired-{uuid4()}@example.com"
    with TestClient(app, base_url="http://127.0.0.1:8000", headers=HEADERS) as client:
        client.post(
            "/api/v1/accounts",
            json={"email": email, "password": "secret", "role": "coach"},
        )
        client.post(
            "/api/v1/sessions",
            json={"email": email, "password": "secret", "remember": True},
        )
        assert client.get("/api/v1/me").status_code == 200

        class FutureDatetime(datetime):
            @classmethod
            def now(cls, tz=None):
                return datetime.now(UTC) + timedelta(days=31)

        monkeypatch.setattr(main, "datetime", FutureDatetime)
        response = client.get("/api/v1/me")
        assert response.status_code == 401
        assert response.json()["code"] == "SESSION_EXPIRED"
        assert client.delete("/api/v1/sessions/current").status_code == 204


def test_malformed_json_is_400_but_invalid_fields_are_422_without_echoing_secrets():
    with TestClient(app, headers=HEADERS) as client:
        broken = client.post(
            "/api/v1/accounts",
            content='{"password":"do-not-echo-this-password", broken',
            headers={"Content-Type": "application/json"},
        )
        assert broken.status_code == 400
        assert broken.json()["code"] == "MALFORMED_REQUEST"
        assert "do-not-echo-this-password" not in broken.text
        invalid = client.post(
            "/api/v1/accounts",
            json={
                "email": "invalid",
                "password": "do-not-echo-this-password",
                "role": "student",
            },
        )
        assert invalid.status_code == 422
        assert invalid.json()["code"] == "MALFORMED_REQUEST"
        assert "do-not-echo-this-password" not in invalid.text
