import json
from concurrent.futures import ThreadPoolExecutor
from uuid import uuid4

import pytest
from fastapi.testclient import TestClient
from test_ai_provider import provider as sdk_provider
from test_plans import today
from test_profiles import HEADERS, account, connect
from test_stage_reviews import preview_stage, stage_case

from app.main import app

provider = sdk_provider


def generate_stage(coach, preview, mode="live", key=None):
    return coach.post(
        f"/api/v1/stage-reviews/{preview['id']}/generate",
        json={"mode": mode, "dataConsent": "fictional"},
        headers={"Idempotency-Key": key or str(uuid4())},
    )


def proposal():
    return {
        "summary": "暂无记录，不能推断执行效果。",
        "findings": [
            {"basisKey": "samples", "text": "有效训练样本为0天。"},
            {"basisKey": "missing", "text": "需先补充缺失记录。"},
        ],
        "adjustments": [
            {
                "kind": "nutrition",
                "instruction": "先核实饮食和过敏条件再制定营养草稿。",
                "basisKeys": ["samples", "missing"],
            }
        ],
        "unresolvedIssues": [],
    }


def test_live_stage_uses_exact_preview_and_preserves_basis_and_source_label(provider):
    _, identifier, coach, relation = stage_case()
    preview = preview_stage(coach, identifier, relation).json()
    provider.content = json.dumps(proposal())
    response = generate_stage(coach, preview)
    assert response.status_code == 200, response.text
    review = response.json()
    assert review["state"] == "ready" and review["mode"] == "live"
    assert review["payload"] == preview["payload"]
    assert review["model"] == "contract-provider-fixture"
    assert review["proposal"] == proposal()
    assert len(provider.calls) == 1
    sent = provider.calls[0]["body"]["messages"][1]["content"]
    assert json.loads(sent) == preview["payload"]


@pytest.mark.parametrize(
    "content,status,expected",
    [
        ("{", 200, "AI_OUTPUT_INVALID"),
        ("   ", 200, "AI_OUTPUT_INVALID"),
        (
            json.dumps(
                {
                    **proposal(),
                    "findings": [{"basisKey": "inventedRecord", "text": "不存在"}],
                }
            ),
            200,
            "AI_OUTPUT_INVALID",
        ),
        (json.dumps(proposal()), 503, "AI_PROVIDER_UNAVAILABLE"),
    ],
)
def test_failed_stage_retains_original_drafts_and_does_not_retry(
    provider, content, status, expected
):
    from test_plans import training_case

    _, identifier, coach, draft, relation = training_case()
    preview = preview_stage(coach, identifier, relation).json()
    provider.content, provider.status = content, status
    response = generate_stage(coach, preview)
    assert response.status_code == 200, response.text
    review = response.json()
    assert review["state"] == "failed" and review["problem"]["code"] == expected
    assert review["proposal"] is None
    assert coach.get(f"/api/v1/drafts/{draft['id']}").json() == draft
    assert len(provider.calls) == 1
    assert (
        coach.post(
            f"/api/v1/stage-reviews/{review['id']}/drafts",
            json={"adjustmentIndex": 0, "safetyConfirmed": True},
        ).status_code
        == 409
    )


def test_stage_generation_releases_locks_and_rejects_changed_basis(provider):
    student, identifier, coach, relation = stage_case()
    preview = preview_stage(coach, identifier, relation).json()
    provider.content = json.dumps(proposal())
    provider.release.clear()

    def run():
        with TestClient(app, headers=HEADERS) as client:
            client.cookies.update(coach.cookies)
            return generate_stage(client, preview)

    with ThreadPoolExecutor(2) as pool:
        future = pool.submit(run)
        try:
            assert provider.entered.wait(timeout=10)
            result = pool.submit(
                student.post,
                f"/api/v1/students/{identifier}/goals",
                headers={"Idempotency-Key": str(uuid4())},
                json={
                    "primaryGoal": "后续目标",
                    "startsOn": today(),
                    "expectedCurrentId": None,
                },
            ).result(timeout=5)
            assert result.status_code == 201, result.text
            assert not future.done()
        finally:
            provider.release.set()
        response = future.result(timeout=10)
    review = response.json()
    assert (
        review["state"] == "failed" and review["problem"]["code"] == "AI_INPUT_CHANGED"
    )


def test_stage_revoke_during_call_denies_completion_and_new_coach_read(provider):
    student, identifier, coach, relation = stage_case()
    preview = preview_stage(coach, identifier, relation).json()
    provider.content = json.dumps(proposal())
    provider.release.clear()

    def run():
        with TestClient(app, headers=HEADERS) as client:
            client.cookies.update(coach.cookies)
            return generate_stage(client, preview)

    with ThreadPoolExecutor(2) as pool:
        future = pool.submit(run)
        try:
            assert provider.entered.wait(timeout=10)
            ended = pool.submit(
                student.post,
                f"/api/v1/relationships/{relation['id']}/end",
                json={"confirm": True},
            ).result(timeout=5)
            assert ended.status_code == 204, ended.text
        finally:
            provider.release.set()
        assert future.result(timeout=10).status_code == 404
    assert coach.get(f"/api/v1/stage-reviews/{preview['id']}").status_code == 404
    next_coach, _, _ = account("coach")
    connect(next_coach, student)
    assert next_coach.get(f"/api/v1/stage-reviews/{preview['id']}").status_code == 404


def test_stage_same_key_during_call_is_pending_and_only_one_provider_call(provider):
    _, identifier, coach, relation = stage_case()
    preview = preview_stage(coach, identifier, relation).json()
    provider.content = json.dumps(proposal())
    provider.release.clear()
    key = str(uuid4())

    def run():
        with TestClient(app, headers=HEADERS) as client:
            client.cookies.update(coach.cookies)
            return generate_stage(client, preview, key=key)

    with ThreadPoolExecutor(2) as pool:
        future = pool.submit(run)
        try:
            assert provider.entered.wait(timeout=10)
            repeated = pool.submit(run).result(timeout=5)
            assert repeated.json()["state"] == "pending"
            changed = generate_stage(coach, preview, "sample", key)
            assert changed.status_code == 409
        finally:
            provider.release.set()
        assert future.result(timeout=10).json()["state"] == "ready"
    assert generate_stage(coach, preview, key=key).json()["state"] == "ready"
    assert len(provider.calls) == 1


def test_stage_supplementary_note_preserves_suggestion_and_allows_private_draft(
    provider,
):
    _, identifier, coach, relation = stage_case()
    preview = preview_stage(coach, identifier, relation).json()
    provider.content = json.dumps({**proposal(), "unresolvedIssues": ["尚未核实过敏"]})
    review = generate_stage(coach, preview).json()
    assert review["state"] == "ready"
    response = coach.post(
        f"/api/v1/stage-reviews/{review['id']}/drafts",
        json={"adjustmentIndex": 0, "safetyConfirmed": True},
    )
    assert response.status_code == 201, response.text
    assert response.json()["publishedVersionId"] is None
    assert response.json()["origin"]["reviewId"] == review["id"]


def test_stage_timeout_retains_original_draft(provider, monkeypatch):
    from test_plans import training_case

    _, identifier, coach, draft, relation = training_case()
    preview = preview_stage(coach, identifier, relation).json()
    provider.release.clear()
    monkeypatch.setenv("DEEPSEEK_TIMEOUT_SECONDS", "0.1")
    try:
        response = generate_stage(coach, preview)
    finally:
        provider.release.set()
    assert response.status_code == 200, response.text
    review = response.json()
    assert review["state"] == "failed" and review["problem"]["code"] == "AI_TIMEOUT"
    assert coach.get(f"/api/v1/drafts/{draft['id']}").json() == draft
