import json
import os
from concurrent.futures import ThreadPoolExecutor
from copy import deepcopy
from datetime import date, timedelta
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from threading import Event, Thread
from types import SimpleNamespace
from uuid import uuid4

import pytest
from fastapi.testclient import TestClient
from test_ai_samples import generate, review_case
from test_plan_lifecycle import edit_draft
from test_profiles import HEADERS

from app.config import Settings
from app.main import app


@pytest.fixture
def provider(monkeypatch):
    # The fixture's loopback server must not traverse the host's system proxy.
    bypass = os.environ.get("no_proxy", os.environ.get("NO_PROXY", ""))
    monkeypatch.delenv("no_proxy", raising=False)
    monkeypatch.setenv(
        "NO_PROXY", ",".join(filter(None, [bypass, "127.0.0.1", "localhost"]))
    )
    state = SimpleNamespace(
        content="",
        finish_reason="stop",
        calls=[],
        status=200,
        entered=Event(),
        release=Event(),
    )
    state.release.set()

    class Handler(BaseHTTPRequestHandler):
        def log_message(self, format, *args):
            pass

        def do_POST(self):
            body = json.loads(self.rfile.read(int(self.headers["Content-Length"])))
            state.calls.append({"path": self.path, "body": body})
            state.entered.set()
            state.release.wait(timeout=10)
            result = {
                "id": "chatcmpl-contract-fixture",
                "object": "chat.completion",
                "created": 1800000000,
                "model": "contract-provider-fixture",
                "choices": [
                    {
                        "index": 0,
                        "message": {"role": "assistant", "content": state.content},
                        "finish_reason": state.finish_reason,
                    }
                ],
                "usage": {
                    "prompt_tokens": 100,
                    "completion_tokens": 80,
                    "total_tokens": 180,
                },
            }
            data = json.dumps(result).encode()
            self.send_response(state.status)
            self.send_header("Content-Type", "application/json")
            self.send_header("Content-Length", str(len(data)))
            self.end_headers()
            try:
                self.wfile.write(data)
            except OSError:
                pass

    server = ThreadingHTTPServer(("127.0.0.1", 0), Handler)
    thread = Thread(
        target=lambda: server.serve_forever(poll_interval=0.01), daemon=True
    )
    thread.start()
    monkeypatch.setenv("DEEPSEEK_BASE_URL", f"http://127.0.0.1:{server.server_port}")
    monkeypatch.setenv("DEEPSEEK_API_KEY", "contract-test-key")
    assert Settings().deepseek_base_url == f"http://127.0.0.1:{server.server_port}"
    try:
        yield state
    finally:
        state.release.set()
        server.shutdown()
        server.server_close()
        thread.join(timeout=2)


def test_sdk_transport_sends_only_preview_payload_and_saves_unadopted_change(provider):
    _, _, coach, draft, _, _, preview = review_case()
    content = deepcopy(draft["content"])
    moved = (date.fromisoformat(draft["startsOn"]) + timedelta(days=2)).isoformat()
    content["sessions"][0]["day"] = moved
    provider.content = json.dumps(
        {
            "kind": "training",
            "startsOn": draft["startsOn"],
            "endsOn": moved,
            "content": content,
            "summary": "将上午训练移到后天，其余保持。",
            "unresolvedIssues": [],
        }
    )
    response = generate(coach, preview, "live")
    assert response.status_code == 200, response.text
    review = response.json()
    assert review["state"] == "ready" and review["mode"] == "live", {
        "problem": review.get("problem"),
        "receivedCalls": len(provider.calls),
    }
    assert review["model"] == "contract-provider-fixture"
    assert review["usage"] == {
        "promptTokens": 100,
        "completionTokens": 80,
        "totalTokens": 180,
    }
    assert review["proposal"]["content"]["sessions"][0]["day"] == moved
    assert coach.get(f"/api/v1/drafts/{draft['id']}").json() == draft
    assert len(provider.calls) == 1
    request = provider.calls[0]
    assert request["path"] == "/chat/completions"
    assert request["body"]["model"] == "deepseek-flash"
    assert request["body"]["response_format"] == {"type": "json_object"}
    sent = next(
        item["content"]
        for item in request["body"]["messages"]
        if item["role"] == "user"
    )
    assert json.loads(sent) == preview["payload"]


def test_manual_edit_completes_during_network_wait_and_stale_result_cannot_overwrite(
    provider,
):
    _, _, coach, draft, _, _, preview = review_case()
    provider.content = json.dumps(
        {
            "kind": "training",
            "startsOn": draft["startsOn"],
            "endsOn": draft["endsOn"],
            "content": draft["content"],
            "summary": "契约夹具建议",
            "unresolvedIssues": [],
        }
    )
    provider.release.clear()

    def run():
        with TestClient(app, headers=HEADERS) as client:
            client.cookies.update(coach.cookies)
            return generate(client, preview, "live")

    with ThreadPoolExecutor(2) as pool:
        result = pool.submit(run)
        try:
            assert provider.entered.wait(timeout=10)
            edited = pool.submit(edit_draft, coach, draft, name="人工编辑保留").result(
                timeout=5
            )
            assert edited["revision"] == 2
            assert not result.done()
        finally:
            provider.release.set()
        response = result.result(timeout=10)
    assert response.status_code == 200, response.text
    review = response.json()
    assert review["state"] == "ready"
    assert review["basedOnRevision"] == 1 and review["currentDraftRevision"] == 2
    decision = coach.post(
        f"/api/v1/ai-reviews/{review['id']}/decision",
        json={"decision": "accept", "draftRevision": 2, "safetyConfirmed": True},
    )
    assert (
        decision.status_code == 409 and decision.json()["code"] == "REVISION_CONFLICT"
    )
    assert coach.get(f"/api/v1/drafts/{draft['id']}").json() == edited


@pytest.mark.parametrize(
    "content,finish_reason", [("{", "stop"), ("   ", "stop"), ("{}", "length")]
)
def test_invalid_blank_or_truncated_provider_output_preserves_manual_draft(
    provider, content, finish_reason
):
    _, _, coach, draft, _, _, preview = review_case()
    provider.content, provider.finish_reason = content, finish_reason
    response = generate(coach, preview, "live")
    assert response.status_code == 200, response.text
    assert response.json()["state"] == "failed"
    assert response.json()["problem"]["code"] == "AI_OUTPUT_INVALID"
    assert response.json()["proposal"] is None
    assert coach.get(f"/api/v1/drafts/{draft['id']}").json() == draft
    assert len(provider.calls) == 1


def test_unapproved_reference_cannot_be_accepted_even_when_valid_json(provider):
    _, _, coach, draft, _, _, preview = review_case()
    content = deepcopy(draft["content"])
    content["sessions"][0]["exercises"][0]["exerciseVersionId"] = str(uuid4())
    provider.content = json.dumps(
        {
            "kind": "training",
            "startsOn": draft["startsOn"],
            "endsOn": draft["endsOn"],
            "content": content,
            "summary": "无法核实引用",
            "unresolvedIssues": [],
        }
    )
    response = generate(coach, preview, "live")
    assert response.status_code == 200, response.text
    review = response.json()
    assert "AI_REFERENCE_OUTSIDE_INPUT" in [
        item["code"] for item in review["conflicts"]
    ]
    assert (
        coach.post(
            f"/api/v1/ai-reviews/{review['id']}/decision",
            json={"decision": "accept", "draftRevision": 1, "safetyConfirmed": True},
        ).status_code
        == 409
    )
    assert coach.get(f"/api/v1/drafts/{draft['id']}").json() == draft


def test_provider_service_failure_keeps_manual_draft_and_does_not_retry(provider):
    _, _, coach, draft, _, _, preview = review_case()
    provider.status = 503
    response = generate(coach, preview, "live")
    assert response.status_code == 200, response.text
    assert response.json()["state"] == "failed"
    assert response.json()["problem"]["code"] == "AI_PROVIDER_UNAVAILABLE"
    assert coach.get(f"/api/v1/drafts/{draft['id']}").json() == draft
    assert len(provider.calls) == 1


def test_provider_timeout_preserves_manual_draft(provider, monkeypatch):
    _, _, coach, draft, _, _, preview = review_case()
    monkeypatch.setenv("DEEPSEEK_TIMEOUT_SECONDS", "0.1")
    provider.release.clear()
    try:
        response = generate(coach, preview, "live")
    finally:
        provider.release.set()
    assert response.status_code == 200, response.text
    assert response.json()["state"] == "failed"
    assert response.json()["problem"]["code"] == "AI_TIMEOUT"
    assert coach.get(f"/api/v1/drafts/{draft['id']}").json() == draft


def test_relationship_end_during_provider_wait_revokes_response_and_result(provider):
    student, _, coach, draft, relation, _, preview = review_case()
    provider.content = json.dumps(
        {
            "kind": "training",
            "startsOn": draft["startsOn"],
            "endsOn": draft["endsOn"],
            "content": draft["content"],
            "summary": "有效关系内的结果",
            "unresolvedIssues": [],
        }
    )
    provider.release.clear()

    def run():
        with TestClient(app, headers=HEADERS) as client:
            client.cookies.update(coach.cookies)
            return generate(client, preview, "live")

    with ThreadPoolExecutor(2) as pool:
        pending = pool.submit(run)
        try:
            assert provider.entered.wait(timeout=10)
            ended = pool.submit(
                student.post,
                f"/api/v1/relationships/{relation['id']}/end",
                json={"confirm": True},
            ).result(timeout=5)
            assert ended.status_code == 204
        finally:
            provider.release.set()
        response = pending.result(timeout=10)
    assert response.status_code == 404
    assert "有效关系内的结果" not in response.text
    assert coach.get(f"/api/v1/ai-reviews/{preview['previewId']}").status_code == 404


def test_parallel_same_generation_key_observes_pending_without_second_provider_call(
    provider,
):
    _, _, coach, draft, _, _, preview = review_case()
    provider.content = json.dumps(
        {
            "kind": "training",
            "startsOn": draft["startsOn"],
            "endsOn": draft["endsOn"],
            "content": draft["content"],
            "summary": "契约夹具原样建议",
            "unresolvedIssues": [],
        }
    )
    provider.release.clear()
    path = f"/api/v1/ai-previews/{preview['previewId']}/generate"
    body = {"mode": "live", "dataConsent": "fictional"}
    key = {"Idempotency-Key": str(uuid4())}

    def run():
        with TestClient(app, headers=HEADERS) as client:
            client.cookies.update(coach.cookies)
            return client.post(path, json=body, headers=key)

    with ThreadPoolExecutor(2) as pool:
        pending = pool.submit(run)
        try:
            assert provider.entered.wait(timeout=10)
            retry = pool.submit(coach.post, path, json=body, headers=key).result(
                timeout=5
            )
            assert retry.status_code == 200 and retry.json()["state"] == "pending"
            assert (
                coach.post(
                    path, json={**body, "mode": "sample"}, headers=key
                ).status_code
                == 409
            )
        finally:
            provider.release.set()
        final = pending.result(timeout=10)
    assert final.status_code == 200 and final.json()["state"] == "ready"
    assert coach.post(path, json=body, headers=key).json()["id"] == final.json()["id"]
    assert len(provider.calls) == 1
