import os
import subprocess
import sys
from datetime import UTC, datetime, timedelta
from pathlib import Path
from uuid import uuid4

from fastapi.testclient import TestClient

from app.main import app

HEADERS = {"Origin": "http://127.0.0.1:5173", "X-FitNourish-Request": "web"}


def test_reset_coach_requires_a_new_password_before_relationship_access():
    admin_email = f"integration-admin-{uuid4()}@example.com"
    password = "Integration-local-password!"
    result = subprocess.run(
        [
            sys.executable,
            "-m",
            "app.bootstrap_admin",
            "--email",
            admin_email,
            "--password-stdin",
        ],
        cwd=Path(__file__).parents[1],
        input=f"{password}\n{password}\n",
        text=True,
        capture_output=True,
        env=os.environ.copy(),
        timeout=30,
    )
    assert result.returncode == 0, result.stderr
    with (
        TestClient(app, headers=HEADERS) as admin,
        TestClient(app, headers=HEADERS) as coach,
        TestClient(app, headers=HEADERS) as student,
    ):
        assert (
            admin.post(
                "/api/v1/sessions",
                json={"email": admin_email, "password": password, "remember": False},
            ).status_code
            == 200
        )
        coach_email = f"integration-coach-{uuid4()}@example.com"
        created = coach.post(
            "/api/v1/accounts",
            json={"email": coach_email, "password": password, "role": "coach"},
        )
        assert created.status_code == 201
        account_id = created.json()["id"]
        assert (
            coach.post(
                "/api/v1/sessions",
                json={"email": coach_email, "password": password, "remember": False},
            ).status_code
            == 200
        )
        assert (
            coach.put(
                "/api/v1/me/coach-profile",
                json={"displayName": "林教练", "introduction": "力量训练，资格自述"},
            ).status_code
            == 200
        )
        invitation = coach.post(
            "/api/v1/invitations",
            json={"expiresAt": (datetime.now(UTC) + timedelta(days=1)).isoformat()},
        ).json()
        learner_email = f"integration-student-{uuid4()}@example.com"
        assert (
            student.post(
                "/api/v1/accounts",
                json={"email": learner_email, "password": password, "role": "student"},
            ).status_code
            == 201
        )
        assert (
            student.post(
                "/api/v1/sessions",
                json={"email": learner_email, "password": password, "remember": False},
            ).status_code
            == 200
        )
        reset = admin.post(f"/api/v1/admin/accounts/{account_id}/password-reset")
        assert reset.status_code == 200
        temporary = reset.json()["temporaryCredential"]
        assert coach.get("/api/v1/me").status_code == 401
        assert (
            student.post(
                "/api/v1/invitations/preview", json={"code": invitation["code"]}
            ).status_code
            == 409
        )
        assert (
            coach.post(
                "/api/v1/sessions",
                json={"email": coach_email, "password": temporary, "remember": False},
            ).status_code
            == 200
        )
        assert coach.get("/api/v1/me").json()["mustChangePassword"] is True
        assert coach.get("/api/v1/relationships").status_code == 403
        unchanged = coach.put(
            "/api/v1/me/password",
            json={"currentPassword": temporary, "newPassword": temporary},
        )
        assert unchanged.status_code == 422
        assert unchanged.json()["code"] == "PASSWORD_UNCHANGED"
        assert (
            coach.put(
                "/api/v1/me/password",
                json={
                    "currentPassword": temporary,
                    "newPassword": "Replacement-integration-password!",
                },
            ).status_code
            == 204
        )
        assert (
            coach.post(
                "/api/v1/sessions",
                json={"email": coach_email, "password": temporary, "remember": False},
            ).status_code
            == 401
        )
        assert (
            coach.post(
                "/api/v1/sessions",
                json={
                    "email": coach_email,
                    "password": "Replacement-integration-password!",
                    "remember": False,
                },
            ).status_code
            == 200
        )
        assert coach.get("/api/v1/relationships").status_code == 200
        assert (
            student.post(
                "/api/v1/invitations/preview", json={"code": invitation["code"]}
            ).json()["displayName"]
            == "林教练"
        )
