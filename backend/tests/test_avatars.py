from concurrent.futures import ThreadPoolExecutor
from datetime import UTC, datetime, timedelta
from threading import Barrier
from uuid import uuid4

from fastapi.testclient import TestClient
from test_photos import image_file
from test_profiles import HEADERS, account, connect

from app.main import app


def upload_avatar(client, *, expected=None, data=None, key=None):
    return client.put(
        "/api/v1/me/avatar",
        data={"expectedAvatarId": str(expected) if expected else ""},
        files={"file": ("avatar.png", data or image_file(), "image/png")},
        headers={"Idempotency-Key": key or str(uuid4())},
    )


def test_own_avatar_replace_retry_clear_preserves_profile(tmp_path, monkeypatch):
    monkeypatch.setenv("PRIVATE_FILES_DIR", str(tmp_path))
    student, identifier, _ = account()
    path = f"/api/v1/accounts/{identifier}/avatar"
    response = student.get(path)
    assert response.status_code == 200, response.text
    assert response.json()["id"] is None
    before = student.get("/api/v1/me/profile").json()
    key = str(uuid4())
    first = upload_avatar(student, key=key)
    assert first.status_code == 200, first.text
    avatar = first.json()
    assert avatar["id"] and avatar["width"] == 640 and avatar["height"] == 800
    assert upload_avatar(student, key=key).json() == avatar
    original_path = f"/api/v1/avatars/{avatar['id']}/content"
    image = student.get(original_path)
    assert image.status_code == 200 and image.headers["content-type"] == "image/webp"
    assert "no-store" in image.headers["cache-control"].split(", ")
    assert "private-files" not in first.text and "path" not in first.text.lower()
    assert upload_avatar(student).status_code == 409
    replaced = upload_avatar(student, expected=avatar["id"])
    assert replaced.status_code == 200, replaced.text
    new = replaced.json()
    assert new["id"] != avatar["id"]
    assert student.get(original_path).status_code == 404
    assert upload_avatar(student, key=key).status_code == 409
    assert (
        student.delete(
            "/api/v1/me/avatar",
            params={"expectedAvatarId": avatar["id"]},
            headers={"Idempotency-Key": str(uuid4())},
        ).status_code
        == 409
    )
    clear_key = str(uuid4())
    for _ in range(2):
        assert (
            student.delete(
                "/api/v1/me/avatar",
                params={"expectedAvatarId": new["id"]},
                headers={"Idempotency-Key": clear_key},
            ).status_code
            == 204
        )
    assert student.get(path).json()["id"] is None
    assert student.get(f"/api/v1/avatars/{new['id']}/content").status_code == 404
    after = student.get("/api/v1/me/profile").json()
    assert after == before


def test_avatar_visibility_follows_current_relation_and_valid_invite(
    tmp_path, monkeypatch
):
    monkeypatch.setenv("PRIVATE_FILES_DIR", str(tmp_path))
    student, student_id, _ = account()
    coach, coach_id, _ = account("coach")
    outsider, _, _ = account()
    admin, _, _ = account("admin")
    relation = connect(coach, student)
    student_avatar = upload_avatar(student).json()
    coach_avatar = upload_avatar(coach).json()
    for viewer, target, picture in (
        (coach, student_id, student_avatar),
        (student, coach_id, coach_avatar),
    ):
        assert viewer.get(f"/api/v1/accounts/{target}/avatar").json() == picture
        assert viewer.get(f"/api/v1/avatars/{picture['id']}/content").status_code == 200
    for viewer in (outsider, admin):
        for target, picture in ((student_id, student_avatar), (coach_id, coach_avatar)):
            assert viewer.get(f"/api/v1/accounts/{target}/avatar").status_code in (
                403,
                404,
            )
            assert viewer.get(
                f"/api/v1/avatars/{picture['id']}/content"
            ).status_code in (403, 404)
    with TestClient(app) as anonymous:
        for avatar_id in (student_avatar["id"], str(uuid4())):
            assert (
                anonymous.get(f"/api/v1/avatars/{avatar_id}/content").status_code == 401
            )
    invitation = coach.post(
        "/api/v1/invitations",
        json={
            "expiresAt": (datetime.now(UTC) + timedelta(days=1)).isoformat(),
        },
    ).json()
    path = "/api/v1/invitations/avatar"
    assert outsider.post(path, json={"code": invitation["code"]}).status_code == 200
    assert (
        outsider.get(f"/api/v1/avatars/{coach_avatar['id']}/content").status_code == 404
    )
    assert (
        student.post(
            f"/api/v1/relationships/{relation['id']}/end",
            json={"confirm": True},
        ).status_code
        == 204
    )
    assert (
        coach.get(f"/api/v1/avatars/{student_avatar['id']}/content").status_code == 404
    )
    assert student.get(f"/api/v1/accounts/{coach_id}/avatar").status_code == 404
    assert coach.delete(f"/api/v1/invitations/{invitation['id']}").status_code == 204
    assert outsider.post(path, json={"code": invitation["code"]}).status_code == 409


def test_invalid_avatar_and_storage_failure_keep_current_avatar_for_retry(
    tmp_path, monkeypatch
):
    root = tmp_path / "files"
    monkeypatch.setenv("PRIVATE_FILES_DIR", str(root))
    student, identifier, _ = account()
    first = upload_avatar(student).json()
    assert (
        upload_avatar(student, expected=first["id"], data=b"not an image").status_code
        == 422
    )
    blocked = tmp_path / "blocked"
    blocked.write_text("not a directory", encoding="utf-8")
    monkeypatch.setenv("PRIVATE_FILES_DIR", str(blocked))
    key = str(uuid4())
    assert upload_avatar(student, expected=first["id"], key=key).status_code == 503
    assert student.get(f"/api/v1/accounts/{identifier}/avatar").json() == first
    monkeypatch.setenv("PRIVATE_FILES_DIR", str(root))
    retried = upload_avatar(student, expected=first["id"], key=key)
    assert retried.status_code == 200, retried.text
    assert retried.json()["id"] != first["id"]
    response = student.put(
        "/api/v1/me/avatar",
        content=b"x" * (11 * 1024 * 1024),
        headers={"Content-Type": "multipart/form-data; boundary=bounded"},
    )
    assert response.status_code == 413


def test_avatar_parallel_upload_deduplicates_and_rejects_stale_replacement(
    tmp_path, monkeypatch
):
    monkeypatch.setenv("PRIVATE_FILES_DIR", str(tmp_path))
    student, identifier, _ = account()
    for same_key in (True, False):
        current = student.get(f"/api/v1/accounts/{identifier}/avatar").json()["id"]
        key = str(uuid4())
        gate = Barrier(2)

        def send(_):
            with TestClient(app, headers=HEADERS) as client:
                client.cookies.update(student.cookies)
                gate.wait(timeout=10)
                return upload_avatar(
                    client, expected=current, key=key if same_key else str(uuid4())
                )

        with ThreadPoolExecutor(2) as pool:
            results = list(pool.map(send, range(2)))
        assert sorted(row.status_code for row in results) == (
            [200, 200] if same_key else [200, 409]
        )
        if same_key:
            assert results[0].json() == results[1].json()


def test_read_during_clear_returns_image_or_not_found_never_stale_row_error(
    tmp_path, monkeypatch
):
    monkeypatch.setenv("PRIVATE_FILES_DIR", str(tmp_path))
    student, _, _ = account()
    for _ in range(4):
        picture = upload_avatar(student).json()
        gate = Barrier(2)

        def request(action):
            with TestClient(
                app, headers=HEADERS, raise_server_exceptions=False
            ) as client:
                client.cookies.update(student.cookies)
                gate.wait(timeout=10)
                if action == "read":
                    return client.get(f"/api/v1/avatars/{picture['id']}/content")
                return client.delete(
                    "/api/v1/me/avatar",
                    params={"expectedAvatarId": picture["id"]},
                    headers={"Idempotency-Key": str(uuid4())},
                )

        with ThreadPoolExecutor(2) as pool:
            read, clear = list(pool.map(request, ("read", "clear")))
        assert read.status_code in (200, 404), read.text
        assert clear.status_code == 204, clear.text


def test_replace_retry_finishes_old_file_cleanup_without_creating_another_avatar(
    tmp_path, monkeypatch
):
    monkeypatch.setenv("PRIVATE_FILES_DIR", str(tmp_path))
    student, identifier, _ = account()
    picture = upload_avatar(student).json()
    # Inject a real external filesystem failure, without replacing business code.
    original = tmp_path / f"{picture['id']}-original.webp"
    backup = tmp_path / "saved-original.webp"
    original.rename(backup)
    original.mkdir()
    key = str(uuid4())
    first = upload_avatar(student, expected=picture["id"], key=key)
    assert first.status_code == 503
    committed = student.get(f"/api/v1/accounts/{identifier}/avatar").json()
    assert committed["id"] != picture["id"]
    original.rmdir()
    backup.rename(original)
    retried = upload_avatar(student, expected=picture["id"], key=key)
    assert retried.status_code == 200, retried.text
    assert retried.json() == committed
    assert student.get(f"/api/v1/avatars/{picture['id']}/content").status_code == 404
