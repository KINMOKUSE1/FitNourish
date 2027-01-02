from concurrent.futures import ThreadPoolExecutor
from datetime import date, timedelta
from threading import Barrier
from uuid import uuid4

from fastapi.testclient import TestClient
from test_meals import meal_case
from test_plans import confirm, today, training_case
from test_profiles import HEADERS, account, connect

from app.main import app


def edit_draft(coach, draft, **changes):
    body = {
        key: draft[key]
        for key in (
            "kind",
            "relationshipId",
            "name",
            "startsOn",
            "endsOn",
            "content",
            "revision",
        )
    }
    response = coach.put(f"/api/v1/drafts/{draft['id']}", json={**body, **changes})
    assert response.status_code == 200, response.text
    return response.json()


def next_day(offset=1):
    return (date.fromisoformat(today()) + timedelta(days=offset)).isoformat()


def test_copy_published_version_keeps_source_immutable_and_creates_private_new_ids():
    student, _, coach, draft, _ = training_case()
    version = confirm(coach, draft).json()
    profile = student.get("/api/v1/me/profile").json()
    assert (
        student.patch(
            "/api/v1/me/profile",
            json={"revision": profile["revision"], "basic": {"weightKg": 76}},
        ).status_code
        == 200
    )
    path = f"/api/v1/plan-versions/{version['id']}/copy"
    body = {"name": "次日调整草稿", "startsOn": next_day()}
    key = {"Idempotency-Key": str(uuid4())}
    response = coach.post(path, json=body, headers=key)
    assert response.status_code == 201, response.text
    copied = response.json()
    assert copied["startsOn"] == copied["endsOn"] == next_day()
    assert copied["content"]["sessions"][0]["day"] == next_day()
    assert (
        copied["content"]["sessions"][0]["id"] != draft["content"]["sessions"][0]["id"]
    )
    assert copied["content"]["sessions"][0]["exercises"][0]["sets"][0]["kg"] == 40
    assert coach.post(path, json=body, headers=key).json()["id"] == copied["id"]
    assert student.get(f"/api/v1/drafts/{copied['id']}").status_code == 403
    old = student.get(f"/api/v1/plan-versions/{version['id']}").json()
    assert old["profileSnapshot"]["basic"]["weightKg"] == 80
    assert old["start"] == today()


def test_shorter_replacement_previews_truncation_without_restoring_old_tail():
    student, identifier, coach, draft, _ = training_case()
    first = draft["content"]["sessions"][0]
    draft = edit_draft(
        coach,
        draft,
        endsOn=next_day(6),
        content={
            "sessions": [
                first,
                {**first, "id": str(uuid4()), "day": next_day()},
                {**first, "id": str(uuid4()), "day": next_day(5)},
            ]
        },
    )
    old = confirm(coach, draft).json()
    copied = coach.post(
        f"/api/v1/plan-versions/{old['id']}/copy",
        json={"name": "次日起较短的新训练", "startsOn": next_day()},
        headers={"Idempotency-Key": str(uuid4())},
    ).json()
    copied = edit_draft(
        coach,
        copied,
        endsOn=next_day(2),
        content={"sessions": [copied["content"]["sessions"][0]]},
    )
    path = f"/api/v1/drafts/{copied['id']}/preview"
    ordinary = coach.post(
        path, json={"draftRevision": copied["revision"], "effectiveFrom": next_day()}
    ).json()
    assert ordinary["previewId"] is None
    response = coach.post(
        path,
        json={
            "draftRevision": copied["revision"],
            "effectiveFrom": next_day(),
            "replaceVersionId": old["id"],
        },
    )
    assert response.status_code == 200, response.text
    preview = response.json()
    assert preview["previewId"] is not None, preview
    assert any(
        change["date"] == next_day(5) and change["action"] == "remove"
        for change in preview["changes"]
    )
    assert any(
        change["action"] == "remove" and "上午训练" in change["description"]
        for change in preview["changes"]
    )
    delivered = coach.post(
        f"/api/v1/drafts/{copied['id']}/deliver",
        json={"draftRevision": copied["revision"], "previewId": preview["previewId"]},
        headers={"Idempotency-Key": str(uuid4())},
    )
    assert delivered.status_code == 201, delivered.text
    calendar = student.get(
        f"/api/v1/students/{identifier}/calendar",
        params={"from": today(), "to": next_day(6)},
    ).json()
    assert [(item["day"], item["versionId"]) for item in calendar["items"]] == [
        (today(), old["id"]),
        (next_day(), delivered.json()["id"]),
    ]
    original = student.get(f"/api/v1/plan-versions/{old['id']}").json()
    assert len(original["workouts"]) == 3
    assert original["effectiveFrom"] == original["effectiveTo"] == today()


def test_starting_after_preview_blocks_same_day_replacement_and_keeps_actuals():
    student, identifier, coach, draft, _ = training_case()
    old = confirm(coach, draft).json()
    copied = coach.post(
        f"/api/v1/plan-versions/{old['id']}/copy",
        json={"name": "当天替换", "startsOn": today()},
        headers={"Idempotency-Key": str(uuid4())},
    ).json()
    preview_body = {
        "draftRevision": 1,
        "effectiveFrom": today(),
        "replaceVersionId": old["id"],
    }
    path = f"/api/v1/drafts/{copied['id']}/preview"
    preview = coach.post(path, json=preview_body).json()
    assert preview["previewId"] is not None
    workout = student.post(
        "/api/v1/workouts",
        json={"slotId": old["workouts"][0]["id"], "performedOn": today()},
        headers={"Idempotency-Key": str(uuid4())},
    )
    assert workout.status_code == 201, workout.text
    response = coach.post(
        f"/api/v1/drafts/{copied['id']}/deliver",
        json={"draftRevision": 1, "previewId": preview["previewId"]},
        headers={"Idempotency-Key": str(uuid4())},
    )
    assert response.status_code == 409, response.text
    blocked = coach.post(path, json=preview_body).json()
    assert blocked["previewId"] is None
    assert "CATEGORY_STARTED" in {item["code"] for item in blocked["conflicts"]}
    assert student.get(f"/api/v1/workouts/{workout.json()['id']}").status_code == 200
    calendar = student.get(
        f"/api/v1/students/{identifier}/calendar",
        params={"from": today(), "to": today()},
    ).json()
    assert {item["versionId"] for item in calendar["items"]} == {old["id"]}


def test_withdraw_future_replacement_does_not_restore_old_tasks_and_retries_safely():
    student, identifier, coach, draft, _ = training_case()
    first = draft["content"]["sessions"][0]
    draft = edit_draft(
        coach,
        draft,
        endsOn=next_day(3),
        content={"sessions": [first, {**first, "id": str(uuid4()), "day": next_day()}]},
    )
    old = confirm(coach, draft).json()
    copied = coach.post(
        f"/api/v1/plan-versions/{old['id']}/copy",
        json={"name": "将来版本", "startsOn": next_day()},
        headers={"Idempotency-Key": str(uuid4())},
    ).json()
    preview = coach.post(
        f"/api/v1/drafts/{copied['id']}/preview",
        json={
            "draftRevision": 1,
            "effectiveFrom": next_day(),
            "replaceVersionId": old["id"],
        },
    ).json()
    version = coach.post(
        f"/api/v1/drafts/{copied['id']}/deliver",
        json={"draftRevision": 1, "previewId": preview["previewId"]},
        headers={"Idempotency-Key": str(uuid4())},
    ).json()
    path = f"/api/v1/plan-versions/{version['id']}/withdraw"
    body = {
        "effectiveFrom": next_day(),
        "expectedEffectiveFrom": next_day(),
        "expectedEffectiveTo": version["effectiveTo"],
        "confirm": True,
    }
    key = {"Idempotency-Key": str(uuid4())}
    response = coach.post(path, json=body, headers=key)
    assert response.status_code == 200, response.text
    assert response.json()["effectiveFrom"] is None
    assert coach.post(path, json=body, headers=key).status_code == 200
    assert student.post(path, json=body, headers=key).status_code == 403
    calendar = student.get(
        f"/api/v1/students/{identifier}/calendar",
        params={"from": today(), "to": next_day(5)},
    ).json()
    assert [(item["day"], item["versionId"]) for item in calendar["items"]] == [
        (today(), old["id"])
    ]
    assert student.get(f"/api/v1/plan-versions/{version['id']}").status_code == 200


def test_registered_meal_blocks_today_even_for_new_coach_but_not_tomorrow():
    student, identifier, old_coach, day, relation = meal_case()
    meal = day["meals"][0]
    recorded = student.put(
        f"/api/v1/meals/{uuid4()}",
        json={
            "revision": 0,
            "mealSlotId": meal["id"],
            "eatenOn": today(),
            "name": "早餐",
            "status": "recorded",
            "items": [
                {"foodVersionId": meal["items"][0]["foodVersionId"], "grams": 150}
            ],
        },
        headers={"Idempotency-Key": str(uuid4())},
    )
    assert recorded.status_code == 200, recorded.text
    assert (
        student.post(
            f"/api/v1/relationships/{relation['id']}/end", json={"confirm": True}
        ).status_code
        == 204
    )
    coach, _, _ = account("coach")
    current = connect(coach, student)
    created = coach.post(
        f"/api/v1/students/{identifier}/drafts",
        json={
            "kind": "nutrition",
            "relationshipId": current["id"],
            "name": "新教练饮食",
            "startsOn": today(),
            "endsOn": today(),
            "content": {
                "days": [
                    {
                        "day": today(),
                        "targets": {
                            "energyKcal": 300,
                            "proteinG": 20,
                            "fatG": 10,
                            "carbohydrateG": 50,
                        },
                        "meals": [
                            {
                                "name": "早餐",
                                "items": [
                                    {
                                        "foodVersionId": meal["items"][0][
                                            "foodVersionId"
                                        ],
                                        "grams": 200,
                                    }
                                ],
                            }
                        ],
                    }
                ]
            },
        },
    ).json()
    preview = coach.post(
        f"/api/v1/drafts/{created['id']}/preview",
        json={"draftRevision": 1, "effectiveFrom": today()},
    ).json()
    assert "CATEGORY_STARTED" in {item["code"] for item in preview["conflicts"]}
    assert preview["previewId"] is None
    changed = edit_draft(
        coach,
        created,
        startsOn=next_day(),
        endsOn=next_day(),
        content={"days": [{**created["content"]["days"][0], "day": next_day()}]},
    )
    assert confirm(coach, changed).status_code == 201
    assert old_coach.get(f"/api/v1/meals/{recorded.json()['id']}").status_code == 404
    assert (
        student.get(f"/api/v1/students/{identifier}/nutrition-days/{today()}").json()[
            "actual"
        ]["energyKcal"]
        == 180
    )


def test_start_and_replacement_compete_under_one_student_lock():
    student, identifier, coach, draft, _ = training_case()
    old = confirm(coach, draft).json()
    copied = coach.post(
        f"/api/v1/plan-versions/{old['id']}/copy",
        json={"name": "并发变更", "startsOn": today()},
        headers={"Idempotency-Key": str(uuid4())},
    ).json()
    preview = coach.post(
        f"/api/v1/drafts/{copied['id']}/preview",
        json={
            "draftRevision": 1,
            "effectiveFrom": today(),
            "replaceVersionId": old["id"],
        },
    ).json()
    barrier = Barrier(2)

    def request(is_start):
        with TestClient(
            app, headers=HEADERS, cookies=dict((student if is_start else coach).cookies)
        ) as client:
            barrier.wait()
            if is_start:
                return client.post(
                    "/api/v1/workouts",
                    json={"slotId": old["workouts"][0]["id"], "performedOn": today()},
                    headers={"Idempotency-Key": str(uuid4())},
                )
            return client.post(
                f"/api/v1/drafts/{copied['id']}/deliver",
                json={"draftRevision": 1, "previewId": preview["previewId"]},
                headers={"Idempotency-Key": str(uuid4())},
            )

    with ThreadPoolExecutor(max_workers=2) as pool:
        results = list(pool.map(request, [True, False]))
    assert sorted(result.status_code for result in results) == [201, 409]
    history = student.get(f"/api/v1/students/{identifier}/workouts").json()["items"]
    assert len(history) == (1 if results[0].status_code == 201 else 0)
    if history:
        assert history[0]["slotId"] == old["workouts"][0]["id"]


def test_replacement_rejects_other_future_version_and_stale_withdrawn_source():
    _, _, coach, draft, _ = training_case()
    draft = edit_draft(coach, draft, endsOn=next_day(2))
    old = confirm(coach, draft).json()
    copy_path = f"/api/v1/plan-versions/{old['id']}/copy"
    future = coach.post(
        copy_path,
        json={"name": "另一未来版本", "startsOn": next_day(4)},
        headers={"Idempotency-Key": str(uuid4())},
    ).json()
    assert confirm(coach, future).status_code == 201
    copied = coach.post(
        copy_path,
        json={"name": "替换旧版本", "startsOn": next_day()},
        headers={"Idempotency-Key": str(uuid4())},
    ).json()
    copied = edit_draft(coach, copied, endsOn=next_day(5))
    path = f"/api/v1/drafts/{copied['id']}/preview"
    request = {
        "draftRevision": copied["revision"],
        "effectiveFrom": next_day(),
        "replaceVersionId": old["id"],
    }
    blocked = coach.post(path, json=request).json()
    assert blocked["previewId"] is None
    assert "PLAN_OVERLAP" in {item["code"] for item in blocked["conflicts"]}
    copied = edit_draft(coach, copied, endsOn=next_day(3))
    preview = coach.post(
        path, json={**request, "draftRevision": copied["revision"]}
    ).json()
    assert preview["previewId"] is not None
    withdrawal = coach.post(
        f"/api/v1/plan-versions/{old['id']}/withdraw",
        json={
            "effectiveFrom": next_day(),
            "expectedEffectiveFrom": today(),
            "expectedEffectiveTo": next_day(2),
            "confirm": True,
        },
        headers={"Idempotency-Key": str(uuid4())},
    )
    assert withdrawal.status_code == 200, withdrawal.text
    stale = coach.post(
        f"/api/v1/drafts/{copied['id']}/deliver",
        json={"draftRevision": copied["revision"], "previewId": preview["previewId"]},
        headers={"Idempotency-Key": str(uuid4())},
    )
    assert stale.status_code == 409
