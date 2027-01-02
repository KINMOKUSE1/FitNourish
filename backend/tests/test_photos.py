from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timedelta
from io import BytesIO
from threading import Barrier
from uuid import uuid4
from zoneinfo import ZoneInfo

from fastapi.testclient import TestClient
from PIL import Image
from test_profiles import HEADERS, account, connect

from app.main import app


def test_photo_parallel_retries_and_role_boundaries(tmp_path, monkeypatch):
    monkeypatch.setenv("PRIVATE_FILES_DIR", str(tmp_path))
    student, identifier, _ = account()
    coach, _, _ = account("coach")
    admin, _, _ = account("admin")
    relationship = connect(coach, student)
    gate = Barrier(2)
    key = str(uuid4())

    def send(_):
        with TestClient(app, headers=HEADERS) as client:
            client.cookies.update(student.cookies)
            gate.wait(timeout=10)
            return upload(client, identifier, key=key)

    with ThreadPoolExecutor(2) as pool:
        results = list(pool.map(send, range(2)))
    assert [r.status_code for r in results] == [201, 201]
    photo = results[0].json()
    assert results[1].json()["id"] == photo["id"]
    assert (
        len(student.get(f"/api/v1/students/{identifier}/photos").json()["items"]) == 1
    )
    for viewer in (admin, coach):
        assert upload(viewer, identifier, angle="back").status_code == 403
        assert viewer.delete(f"/api/v1/photos/{photo['id']}").status_code == 403
        assert (
            viewer.put(
                f"/api/v1/photos/{photo['id']}/grants/{relationship['id']}",
                headers={"Idempotency-Key": str(uuid4())},
            ).status_code
            == 403
        )
    assert admin.get(f"/api/v1/photos/{photo['id']}/content").status_code == 403
    with TestClient(app, headers=HEADERS) as anonymous:
        for identifier_to_read in (photo["id"], str(uuid4())):
            assert (
                anonymous.get(
                    f"/api/v1/photos/{identifier_to_read}/content"
                ).status_code
                == 401
            )
    body = [
        (
            b'--bounded\r\nContent-Disposition: form-data; name="file"; '
            b'filename="x.png"\r\nContent-Type: image/png\r\n\r\n'
        ),
        b"x" * (11 * 1024 * 1024),
        b"\r\n--bounded--\r\n",
    ]
    response = student.post(
        f"/api/v1/students/{identifier}/photos",
        content=iter(body),
        headers={"Content-Type": "multipart/form-data; boundary=bounded"},
    )
    assert response.status_code == 413, response.text


def test_photo_grants_revoke_end_and_rebind_never_restore_old_access(
    tmp_path, monkeypatch
):
    monkeypatch.setenv("PRIVATE_FILES_DIR", str(tmp_path))
    student, identifier, _ = account()
    first, _, _ = account("coach")
    old = connect(first, student)
    photo = upload(student, identifier).json()
    student.post(f"/api/v1/relationships/{old['id']}/end", json={"confirm": True})
    second, _, _ = account("coach")
    current = connect(second, student)
    path = f"/api/v1/photos/{photo['id']}/content"
    assert second.get(path).status_code == 404
    grant = f"/api/v1/photos/{photo['id']}/grants/{current['id']}"
    key = {"Idempotency-Key": str(uuid4())}
    result = student.put(grant, headers=key)
    assert result.status_code == 200, result.text
    for variant in ("original", "thumbnail"):
        assert second.get(path, params={"variant": variant}).status_code == 200
        assert first.get(path, params={"variant": variant}).status_code == 404
    assert student.delete(grant).status_code == 204
    assert second.get(path).status_code == 404
    assert student.put(grant, headers=key).status_code == 200
    assert second.get(path).status_code == 404
    assert (
        student.put(grant, headers={"Idempotency-Key": str(uuid4())}).status_code == 200
    )
    student.post(f"/api/v1/relationships/{current['id']}/end", json={"confirm": True})
    assert second.get(path).status_code == 404
    next_relation = connect(second, student)
    assert next_relation["id"] != current["id"]
    for variant in ("original", "thumbnail"):
        assert second.get(path, params={"variant": variant}).status_code == 404
    assert student.delete(f"/api/v1/photos/{photo['id']}").status_code == 204
    assert student.get(path).status_code == 404
    assert student.get(f"/api/v1/students/{identifier}/photos").json()["items"] == []


def image_file():
    output = BytesIO()
    image = Image.new("RGB", (640, 800), "#24674e")
    image.save(output, format="PNG")
    return output.getvalue()


def test_jpeg_orientation_metadata_validation_and_backfill_privacy(
    tmp_path, monkeypatch
):
    monkeypatch.setenv("PRIVATE_FILES_DIR", str(tmp_path))
    student, identifier, _ = account()
    coach, _, _ = account("coach")
    connect(coach, student)
    output = BytesIO()
    image = Image.new("RGB", (640, 800), "#24674e")
    exif = Image.Exif()
    exif[274] = 6
    exif[315] = "private synthetic author"
    image.save(output, format="JPEG", exif=exif)
    path = f"/api/v1/students/{identifier}/photos"
    day = (
        datetime.now(ZoneInfo("Asia/Shanghai")).date() - timedelta(days=7)
    ).isoformat()
    headers = {"Idempotency-Key": str(uuid4())}
    form = {"takenOn": day, "angle": "side"}
    files = {"file": ("synthetic.jpg", output.getvalue(), "image/jpeg")}
    photo = student.post(path, data=form, files=files, headers=headers)
    assert photo.status_code == 201, photo.text
    photo = photo.json()
    assert (photo["width"], photo["height"]) == (800, 640)
    assert photo["sharedWithCurrentCoach"] is False
    assert (
        student.post(path, data=form, files=files, headers=headers).json()["id"]
        == photo["id"]
    )
    content = f"/api/v1/photos/{photo['id']}/content"
    assert coach.get(content).status_code == 404
    with Image.open(
        BytesIO(student.get(content, params={"variant": "original"}).content)
    ) as decoded:
        assert not decoded.getexif()
    assert (
        student.post(
            path,
            data=form,
            files={"file": ("fake.jpg", b"not an image", "image/jpeg")},
            headers={"Idempotency-Key": str(uuid4())},
        ).status_code
        == 422
    )
    assert (
        student.post(
            path,
            data=form,
            files={"file": ("huge.png", b"x" * (10 * 1024 * 1024 + 1), "image/png")},
            headers={"Idempotency-Key": str(uuid4())},
        ).status_code
        == 413
    )
    assert len(student.get(path).json()["items"]) == 1


def upload(student, identifier, day=None, angle="front", key=None):
    return student.post(
        f"/api/v1/students/{identifier}/photos",
        data={
            "takenOn": day
            or datetime.now(ZoneInfo("Asia/Shanghai")).date().isoformat(),
            "angle": angle,
        },
        files={"file": ("synthetic.png", image_file(), "image/png")},
        headers={"Idempotency-Key": key or str(uuid4())},
    )


def test_photos_create_list_and_both_variants_require_current_access(
    tmp_path, monkeypatch
):
    monkeypatch.setenv("PRIVATE_FILES_DIR", str(tmp_path))
    student, identifier, _ = account()
    coach, _, _ = account("coach")
    connect(coach, student)
    outsider, _, _ = account()
    result = upload(student, identifier)
    assert result.status_code == 201, result.text
    photo = result.json()
    assert photo["width"] == 640 and photo["height"] == 800
    assert "path" not in photo
    for viewer in (student, coach):
        listing = viewer.get(f"/api/v1/students/{identifier}/photos")
        assert listing.status_code == 200
        assert [p["id"] for p in listing.json()["items"]] == [photo["id"]]
        for variant in ("original", "thumbnail"):
            image = viewer.get(
                f"/api/v1/photos/{photo['id']}/content", params={"variant": variant}
            )
            assert image.status_code == 200
            assert image.headers["content-type"] == "image/webp"
            assert "no-store" in image.headers["cache-control"]
            with Image.open(BytesIO(image.content)) as decoded:
                assert decoded.size == (
                    (640, 800) if variant == "original" else (256, 320)
                )
    for variant in ("original", "thumbnail"):
        assert (
            outsider.get(
                f"/api/v1/photos/{photo['id']}/content", params={"variant": variant}
            ).status_code
            == 404
        )
