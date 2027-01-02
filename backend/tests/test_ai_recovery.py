import json
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timedelta
from uuid import uuid4

import pytest
from fastapi.testclient import TestClient
from test_ai_provider import provider as sdk_provider
from test_ai_samples import review_case
from test_profiles import HEADERS
from test_stage_provider import proposal
from test_stage_reviews import preview_stage, stage_case

from app.main import app

provider = sdk_provider


@pytest.mark.parametrize("kind", ["draft", "stage"])
def test_interrupted_pending_expires_on_read_and_retry_never_calls_provider_twice(
    provider, monkeypatch, kind
):
    draft = None
    if kind == "draft":
        _, _, coach, draft, _, _, preview = review_case()
        identifier = preview["previewId"]
        generate_path = f"/api/v1/ai-previews/{identifier}/generate"
        read_path = f"/api/v1/ai-reviews/{identifier}"
        content = {
            "kind": "training",
            "startsOn": draft["startsOn"],
            "endsOn": draft["endsOn"],
            "content": draft["content"],
            "summary": "受控外部输出",
            "unresolvedIssues": [],
        }
    else:
        _, student_id, coach, relation = stage_case()
        identifier = preview_stage(coach, student_id, relation).json()["id"]
        generate_path = f"/api/v1/stage-reviews/{identifier}/generate"
        read_path = f"/api/v1/stage-reviews/{identifier}"
        content = proposal()
    provider.content = json.dumps(content)
    provider.release.clear()
    body = {"mode": "live", "dataConsent": "fictional"}
    key = {"Idempotency-Key": str(uuid4())}

    class AdvancedClock(datetime):
        @classmethod
        def now(cls, tz=None):
            return datetime.now(tz) + timedelta(minutes=11)

    def run():
        with TestClient(app, headers=HEADERS) as client:
            client.cookies.update(coach.cookies)
            return client.post(generate_path, json=body, headers=key)

    with ThreadPoolExecutor(2) as pool:
        pending = pool.submit(run)
        try:
            assert provider.entered.wait(timeout=10)
            monkeypatch.setattr("app.ai.lifetime.datetime", AdvancedClock)
            response = coach.get(read_path)
            assert response.status_code == 200, response.text
            assert response.json()["state"] == "failed"
            assert response.json()["problem"]["code"] == "AI_PREVIEW_EXPIRED"
            assert response.json()["proposal"] is None
        finally:
            provider.release.set()
        completed = pending.result(timeout=10)
    assert completed.json()["state"] == "failed"
    assert completed.json()["problem"]["code"] == "AI_PREVIEW_EXPIRED"
    assert coach.post(generate_path, json=body, headers=key).json()["state"] == "failed"
    assert len(provider.calls) == 1
    if kind == "draft":
        assert draft is not None
        assert coach.get(f"/api/v1/drafts/{draft['id']}").json() == draft
