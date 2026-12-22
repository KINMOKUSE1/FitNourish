from uuid import uuid4

from test_ai_samples import review_case
from test_library import food
from test_nutrition_plans import nutrition_case
from test_profiles import account


def test_selected_equipment_must_match_explicit_student_equipment():
    student, _, coach, draft, _, body, _ = review_case()
    profile = student.get("/api/v1/me/profile").json()
    assert (
        student.patch(
            "/api/v1/me/profile",
            json={
                "revision": profile["revision"],
                "training": {"equipment": "仅瑜伽垫"},
            },
        ).status_code
        == 200
    )
    response = coach.post(f"/api/v1/drafts/{draft['id']}/ai-previews", json=body)
    assert response.status_code == 200, response.text
    preview = response.json()
    assert preview["canGenerate"] is False and preview["previewId"] is None
    assert "AI_EQUIPMENT_UNCONFIRMED" in [item["code"] for item in preview["conflicts"]]


def test_named_allergen_in_selected_food_blocks_even_with_review_note():
    student, _, coach, draft, _ = nutrition_case()
    profile = student.get("/api/v1/me/profile").json()
    assert (
        student.patch(
            "/api/v1/me/profile",
            json={
                "revision": profile["revision"],
                "diet": {
                    "dietType": "普通饮食",
                    "mealsPerDay": 3,
                    "allergies": "known",
                    "allergyDetails": "花生",
                },
            },
        ).status_code
        == 200
    )
    admin, _, _ = account("admin")
    selected = admin.post(
        "/api/v1/admin/library/foods", json=food(name=f"花生-{uuid4()}")
    ).json()
    response = coach.post(
        f"/api/v1/drafts/{draft['id']}/ai-previews",
        json={
            "draftRevision": draft["revision"],
            "resourceVersionIds": [selected["versionId"]],
            "instruction": "起草饮食",
            "riskReview": "教练已核对限制",
        },
    )
    assert response.status_code == 200, response.text
    assert response.json()["canGenerate"] is False
    assert "AI_ALLERGEN_CONFLICT" in [
        item["code"] for item in response.json()["conflicts"]
    ]


def test_unknown_allergies_block_even_when_other_nutrition_fields_are_ready():
    student, _, coach, draft, _ = nutrition_case()
    profile = student.get("/api/v1/me/profile").json()
    assert (
        student.patch(
            "/api/v1/me/profile",
            json={
                "revision": profile["revision"],
                "diet": {
                    "dietType": "普通饮食",
                    "mealsPerDay": 3,
                    "allergies": "unknown",
                },
            },
        ).status_code
        == 200
    )
    ref = draft["content"]["days"][0]["meals"][0]["items"][0]["foodVersionId"]
    response = coach.post(
        f"/api/v1/drafts/{draft['id']}/ai-previews",
        json={
            "draftRevision": draft["revision"],
            "resourceVersionIds": [ref],
            "instruction": "起草饮食",
        },
    )
    assert response.status_code == 200 and response.json()["canGenerate"] is False
    assert "PROFILE_UNCONFIRMED" in [
        item["code"] for item in response.json()["conflicts"]
    ]
