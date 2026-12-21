from datetime import date, timedelta

from test_library import exercise, food
from test_plans import confirm, today
from test_profiles import account, connect, training_ready


def nutrition_case():
    admin, _, _ = account("admin")
    item = admin.post(
        "/api/v1/admin/library/foods",
        json=food(energyKcal=120, proteinG=5, fatG=4, carbohydrateG=16),
    ).json()
    student, identifier, _ = account()
    coach, _, _ = account("coach")
    relation = connect(coach, student)
    assert (
        student.patch(
            "/api/v1/me/profile", json={"revision": 0, **training_ready()}
        ).status_code
        == 200
    )
    body = {
        "kind": "nutrition",
        "name": "每日餐次",
        "relationshipId": relation["id"],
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
                                {"foodVersionId": item["versionId"], "grams": 200}
                            ],
                        }
                    ],
                }
            ]
        },
    }
    created = coach.post(f"/api/v1/students/{identifier}/drafts", json=body)
    assert created.status_code == 201, created.text
    return student, identifier, coach, created.json(), relation


def test_nutrition_delivers_independently_and_keeps_old_food_values():
    student, identifier, coach, draft, relation = nutrition_case()
    assert (
        student.patch(
            "/api/v1/me/profile",
            json={
                "revision": 1,
                "diet": {"dietType": "普通饮食", "mealsPerDay": 3, "allergies": "none"},
            },
        ).status_code
        == 200
    )
    admin, _, _ = account("admin")
    action = admin.post("/api/v1/admin/library/exercises", json=exercise()).json()
    training = coach.post(
        f"/api/v1/students/{identifier}/drafts",
        json={
            "kind": "training",
            "relationshipId": relation["id"],
            "name": "独立训练",
            "startsOn": today(),
            "endsOn": today(),
            "content": {
                "sessions": [
                    {
                        "title": "训练",
                        "day": today(),
                        "exercises": [
                            {
                                "exerciseVersionId": action["versionId"],
                                "sets": [{"kg": 40, "reps": 10}],
                            }
                        ],
                    }
                ]
            },
        },
    ).json()
    assert confirm(coach, training).status_code == 201
    delivered = confirm(coach, draft)
    assert delivered.status_code == 201, delivered.text
    version = delivered.json()
    assert version["days"][0]["planned"] == {
        "energyKcal": 240,
        "proteinG": 10,
        "fatG": 8,
        "carbohydrateG": 32,
    }
    calendar = student.get(
        f"/api/v1/students/{identifier}/calendar",
        params={"from": today(), "to": today()},
    ).json()
    assert {item["kind"] for item in calendar["items"]} == {"training", "nutrition"}
    assert (
        next(item for item in calendar["items"] if item["kind"] == "nutrition")[
            "actual"
        ]
        is None
    )
    source = draft["foodReferences"][0]
    payload = {
        key: source[key]
        for key in (
            "name",
            "category",
            "state",
            "unit",
            "energyKcal",
            "proteinG",
            "fatG",
            "carbohydrateG",
            "source",
            "isDemo",
        )
    }
    assert (
        admin.put(
            f"/api/v1/admin/library/foods/{source['id']}",
            json={**payload, "energyKcal": 180, "revision": 1, "enabled": False},
        ).status_code
        == 200
    )
    frozen = student.get(f"/api/v1/plan-versions/{version['id']}")
    assert frozen.status_code == 200
    assert frozen.json()["days"][0]["planned"]["energyKcal"] == 240


def test_nutrition_preview_reports_targets_and_totals_and_blocks_missing_diet():
    student, _, coach, draft, _ = nutrition_case()
    path = f"/api/v1/drafts/{draft['id']}/preview"
    request = {"draftRevision": 1, "effectiveFrom": today()}
    result = coach.post(path, json=request)
    assert result.status_code == 200, result.text
    preview = result.json()
    assert preview["previewId"] is None
    assert "PROFILE_INCOMPLETE" in {c["code"] for c in preview["conflicts"]}
    summary = preview["nutritionSummary"][0]
    assert summary["planned"] == {
        "energyKcal": 240,
        "proteinG": 10,
        "fatG": 8,
        "carbohydrateG": 32,
    }
    assert summary["difference"] == {
        "energyKcal": -60,
        "proteinG": -10,
        "fatG": -2,
        "carbohydrateG": -18,
    }
    assert (
        student.patch(
            "/api/v1/me/profile",
            json={
                "revision": 1,
                "diet": {"dietType": "普通饮食", "mealsPerDay": 3, "allergies": "none"},
            },
        ).status_code
        == 200
    )
    ready = coach.post(path, json=request).json()
    assert ready["previewId"] is not None
    assert ready["conflicts"] == []


def test_copying_a_nutrition_day_makes_independent_meals_and_rejects_overwrite():
    _, _, coach, draft, _ = nutrition_case()
    tomorrow = (date.fromisoformat(today()) + timedelta(days=1)).isoformat()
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
    body["endsOn"] = tomorrow
    draft = coach.put(f"/api/v1/drafts/{draft['id']}", json=body).json()
    path = f"/api/v1/drafts/{draft['id']}/nutrition-days/copy"
    copied = coach.post(
        path, json={"draftRevision": 2, "sourceDay": today(), "targetDay": tomorrow}
    )
    assert copied.status_code == 200, copied.text
    draft = copied.json()
    assert (
        draft["content"]["days"][0]["meals"][0]["id"]
        != draft["content"]["days"][1]["meals"][0]["id"]
    )
    draft["content"]["days"][1]["meals"][0]["items"][0]["grams"] = 100
    saved = coach.put(
        f"/api/v1/drafts/{draft['id']}",
        json={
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
        },
    )
    assert saved.status_code == 200
    days = saved.json()["content"]["days"]
    assert [day["meals"][0]["items"][0]["grams"] for day in days] == [200, 100]
    assert (
        coach.post(
            path, json={"draftRevision": 4, "sourceDay": today(), "targetDay": tomorrow}
        ).status_code
        == 409
    )


def test_coach_saves_incomplete_nutrition_draft_separately_from_training():
    student, identifier, _ = account()
    coach, _, _ = account("coach")
    relation = connect(coach, student)
    path = f"/api/v1/students/{identifier}/drafts"
    created = coach.post(
        path,
        json={
            "kind": "nutrition",
            "name": "手工营养草稿",
            "relationshipId": relation["id"],
            "startsOn": today(),
            "endsOn": today(),
            "content": {"days": []},
        },
    )
    assert created.status_code == 201, created.text
    draft = created.json()
    assert draft["content"] == {"days": []}
    assert draft["kind"] == "nutrition"
    assert (
        coach.get(path, params={"kind": "nutrition"}).json()["items"][0]["id"]
        == draft["id"]
    )
    assert coach.get(path, params={"kind": "training"}).json()["items"] == []
    assert student.get(f"/api/v1/drafts/{draft['id']}").status_code == 403
