from concurrent.futures import ThreadPoolExecutor
from threading import Barrier
from uuid import uuid4

from fastapi.testclient import TestClient
from test_profiles import HEADERS, account

from app.main import app


def test_concurrent_create_retry_returns_the_same_resource_and_version():
    admin, _, _ = account("admin")
    body = exercise()
    key = {"Idempotency-Key": str(uuid4())}
    barrier = Barrier(2)
    path = "/api/v1/admin/library/exercises"

    def send(_):
        with TestClient(app, headers=HEADERS) as client:
            client.cookies.update(admin.cookies)
            barrier.wait(timeout=10)
            return client.post(path, json=body, headers=key)

    with ThreadPoolExecutor(2) as pool:
        responses = list(pool.map(send, range(2)))
    assert [r.status_code for r in responses] == [201, 201]
    assert responses[0].json()["versionId"] == responses[1].json()["versionId"]
    assert (
        admin.post(path, json={**body, "name": "变动内容"}, headers=key).status_code
        == 409
    )


def food(**changes):
    return {
        "name": f"米饭-{uuid4()}",
        "category": "主食",
        "state": "raw",
        "unit": "per_100g",
        "energyKcal": 350,
        "proteinG": 7,
        "fatG": 1,
        "carbohydrateG": 78,
        "source": "自编教学样例，非真实营养建议",
        "isDemo": True,
        **changes,
    }


def test_food_requires_unit_and_source_and_preserves_versions_and_raw_cooked_identity():
    admin, _, _ = account("admin")
    coach, _, _ = account("coach")
    path = "/api/v1/admin/library/foods"
    name = f"米饭-{uuid4()}"
    first = admin.post(path, json=food(name=name))
    assert first.status_code == 201, first.text
    assert admin.post(path, json=food(name=name, state="cooked")).status_code == 201
    assert admin.post(path, json=food(name=f"  {name.upper()}  ")).status_code == 409
    for change in ({"fatG": -1}, {"unit": None}, {"source": "  "}):
        assert admin.post(path, json=food(**change)).status_code == 422
    no_unit = food()
    no_unit.pop("unit")
    assert admin.post(path, json=no_unit).status_code == 422
    item = first.json()
    assert (
        admin.put(
            f"{path}/{item['id']}",
            json={**food(name=name, state="cooked"), "revision": 1, "enabled": True},
        ).status_code
        == 409
    )
    edited = admin.put(
        f"{path}/{item['id']}",
        json={**food(name=name, energyKcal=360), "revision": 1, "enabled": False},
    )
    assert edited.status_code == 200
    selected = coach.get("/api/v1/library/foods", params={"search": name}).json()[
        "items"
    ]
    assert [v["state"] for v in selected] == ["cooked"]
    history = coach.get(f"/api/v1/library/foods/{item['id']}/versions").json()["items"]
    assert {v["energyKcal"] for v in history} == {350, 360}
    assert coach.post(path, json=food()).status_code == 403
    assert (
        coach.put(
            f"{path}/{item['id']}", json={**food(), "revision": 2, "enabled": True}
        ).status_code
        == 403
    )


def exercise(**changes):
    return {
        "name": f"深蹲-{uuid4()}",
        "bodyPart": "腿部",
        "equipment": "哑铃",
        "measureKind": "weighted_reps",
        "instructions": "保持背部稳定，下蹲后站起。",
        **changes,
    }


def test_admin_creates_three_kinds_and_new_picker_filters_and_hides_disabled_versions():
    admin, _, _ = account("admin")
    student, _, _ = account()
    prefix = f"库测试-{uuid4()}"
    first = None
    for kind in ("weighted_reps", "bodyweight_reps", "timed"):
        response = admin.post(
            "/api/v1/admin/library/exercises",
            json=exercise(name=f"{prefix}-{kind}", measureKind=kind),
        )
        assert response.status_code == 201, response.text
        first = first or response.json()
    assert first is not None
    picker = "/api/v1/library/exercises"
    assert (
        len(
            student.get(
                picker,
                params={"search": prefix, "bodyPart": "腿部", "equipment": "哑铃"},
            ).json()["items"]
        )
        == 3
    )
    changed = admin.put(
        f"/api/v1/admin/library/exercises/{first['id']}",
        json={
            **exercise(name=first["name"], instructions="更清楚的指导"),
            "revision": 1,
            "enabled": False,
        },
    )
    assert changed.status_code == 200
    assert len(student.get(picker, params={"search": prefix}).json()["items"]) == 2
    versions = student.get(f"{picker}/{first['id']}/versions").json()["items"]
    assert len(versions) == 2
    assert any(
        v["versionId"] == first["versionId"]
        and v["instructions"] == "保持背部稳定，下蹲后站起。"
        for v in versions
    )
    assert (
        student.post("/api/v1/admin/library/exercises", json=exercise()).status_code
        == 403
    )
    assert (
        admin.post(
            "/api/v1/admin/library/exercises", json={"name": "不完整"}
        ).status_code
        == 422
    )
    assert (
        admin.put(
            f"/api/v1/admin/library/exercises/{first['id']}",
            json={**exercise(), "revision": 1, "enabled": True},
        ).status_code
        == 409
    )
