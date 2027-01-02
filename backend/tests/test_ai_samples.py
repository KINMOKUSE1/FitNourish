from uuid import uuid4

from test_plans import training_case


def review_case():
    student, identifier, coach, draft, relation = training_case()
    ref = draft["content"]["sessions"][0]["exercises"][0]["exerciseVersionId"]
    body = {
        "draftRevision": draft["revision"],
        "resourceVersionIds": [ref],
        "instruction": "演示起草",
    }
    preview = coach.post(f"/api/v1/drafts/{draft['id']}/ai-previews", json=body)
    assert preview.status_code == 200 and preview.json()["canGenerate"], preview.text
    return student, identifier, coach, draft, relation, body, preview.json()


def generate(coach, preview, mode="sample"):
    return coach.post(
        f"/api/v1/ai-previews/{preview['previewId']}/generate",
        json={"mode": mode, "dataConsent": "fictional"},
        headers={"Idempotency-Key": str(uuid4())},
    )


def test_sample_is_explicit_review_reject_preserves_and_accept_only_changes_draft():
    student, identifier, coach, draft, _, body, preview = review_case()
    response = generate(coach, preview)
    assert response.status_code == 200, response.text
    review = response.json()
    assert review["state"] == "ready" and review["mode"] == "sample"
    assert review["model"] == "prebuilt-sample"
    assert "演示样例" in review["proposal"]["summary"]
    path = f"/api/v1/drafts/{draft['id']}"
    assert coach.get(path).json() == draft
    decision = f"/api/v1/ai-reviews/{review['id']}/decision"
    rejected = coach.post(
        decision,
        json={"decision": "reject", "draftRevision": 1, "safetyConfirmed": False},
    )
    assert rejected.status_code == 200 and rejected.json()["state"] == "rejected"
    assert coach.get(path).json() == draft
    next_preview = coach.post(path + "/ai-previews", json=body).json()
    next_review = generate(coach, next_preview).json()
    adopted = coach.post(
        f"/api/v1/ai-reviews/{next_review['id']}/decision",
        json={
            "decision": "accept",
            "draftRevision": 1,
            "safetyConfirmed": True,
        },
    )
    assert adopted.status_code == 200, adopted.text
    assert adopted.json()["state"] == "accepted"
    after = coach.get(path).json()
    assert after["revision"] == 2 and after["content"] != draft["content"]
    assert after["publishedVersionId"] is None
    calendar = student.get(
        f"/api/v1/students/{identifier}/calendar",
        params={"from": draft["startsOn"], "to": draft["endsOn"]},
    ).json()
    assert calendar["items"] == []


def test_ai_requires_explicit_data_consent_and_only_current_author_coach_can_read():
    from test_profiles import account, connect

    student, _, coach, draft, relation, _, preview = review_case()
    path = f"/api/v1/ai-previews/{preview['previewId']}/generate"
    assert (
        coach.post(
            path, json={"mode": "sample"}, headers={"Idempotency-Key": str(uuid4())}
        ).status_code
        == 422
    )
    review = generate(coach, preview).json()
    review_path = f"/api/v1/ai-reviews/{review['id']}"
    assert student.get(review_path).status_code == 403
    stranger, _, _ = account("coach")
    admin, _, _ = account("admin")
    assert stranger.get(review_path).status_code == 404
    assert admin.get(review_path).status_code == 403
    assert (
        student.post(
            f"/api/v1/relationships/{relation['id']}/end", json={"confirm": True}
        ).status_code
        == 204
    )
    assert coach.get(review_path).status_code == 404
    assert (
        coach.post(
            review_path + "/decision",
            json={"decision": "accept", "draftRevision": 1, "safetyConfirmed": True},
        ).status_code
        == 404
    )
    connect(stranger, student)
    assert stranger.get(review_path).status_code == 404


def test_missing_live_configuration_preserves_preview_for_manual_or_sample_path(
    monkeypatch,
):
    monkeypatch.setenv("DEEPSEEK_API_KEY", "")
    _, _, coach, draft, _, _, preview = review_case()
    assert preview["configured"] is False
    result = generate(coach, preview, "live")
    assert result.status_code == 503 and result.json()["code"] == "AI_NOT_CONFIGURED"
    assert coach.get(f"/api/v1/drafts/{draft['id']}").json() == draft
    assert generate(coach, preview).json()["state"] == "ready"


def test_profile_update_keeps_generated_snapshot_and_allows_editable_draft_adoption():
    student, _, coach, draft, _, _, preview = review_case()
    review = generate(coach, preview).json()
    profile = student.get("/api/v1/me/profile").json()
    assert (
        student.patch(
            "/api/v1/me/profile",
            json={"revision": profile["revision"], "goal": {"primaryGoal": "提升力量"}},
        ).status_code
        == 200
    )
    response = coach.get(f"/api/v1/ai-reviews/{review['id']}")
    assert response.status_code == 200
    assert response.json()["conflicts"] == []
    assert response.json()["payload"] == review["payload"]
    adopted = coach.post(
        f"/api/v1/ai-reviews/{review['id']}/decision",
        json={"decision": "accept", "draftRevision": 1, "safetyConfirmed": True},
    )
    assert adopted.status_code == 200 and adopted.json()["state"] == "accepted"
    saved = coach.get(f"/api/v1/drafts/{draft['id']}").json()
    assert saved["content"] == review["proposal"]["content"]
    assert saved["publishedVersionId"] is None
