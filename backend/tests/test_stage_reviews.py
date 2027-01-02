import json
from datetime import UTC, datetime, timedelta
from uuid import uuid4
from zoneinfo import ZoneInfo

from test_profiles import account, connect


def stage_case():
    student, identifier, _ = account()
    coach, _, _ = account("coach")
    relation = connect(coach, student)
    return student, identifier, coach, relation


def preview_stage(coach, identifier, relation, days=7):
    return coach.post(
        f"/api/v1/students/{identifier}/stage-previews",
        json={"relationshipId": relation["id"], "days": days},
    )


def test_goal_ending_at_beijing_window_start_is_still_part_of_stage_basis(
    business_clock, monkeypatch
):
    student, identifier, coach, relation = stage_case()
    start = business_clock.current_day - timedelta(days=6)
    instant = datetime.combine(start, datetime.min.time(), ZoneInfo("Asia/Shanghai"))
    instant += timedelta(minutes=1)

    class GoalClock(datetime):
        @classmethod
        def now(cls, tz=None):
            return instant.astimezone(tz or UTC)

    monkeypatch.setattr("app.metrics.router.datetime", GoalClock)
    path = f"/api/v1/students/{identifier}/goals"
    old = student.post(
        path,
        headers={"Idempotency-Key": str(uuid4())},
        json={
            "primaryGoal": "窗口首日结束的目标",
            "startsOn": (start - timedelta(days=1)).isoformat(),
            "expectedCurrentId": None,
        },
    )
    assert old.status_code == 201, old.text
    current = student.post(
        path,
        headers={"Idempotency-Key": str(uuid4())},
        json={
            "primaryGoal": "新的阶段目标",
            "startsOn": start.isoformat(),
            "expectedCurrentId": old.json()["id"],
        },
    )
    assert current.status_code == 201, current.text
    response = preview_stage(coach, identifier, relation)
    assert response.status_code == 200, response.text
    assert {goal["primaryGoal"] for goal in response.json()["payload"]["goals"]} == {
        "窗口首日结束的目标",
        "新的阶段目标",
    }


def test_stage_preview_uses_progress_basis_and_explicit_missing_samples_without_ids():
    student, identifier, coach, relation = stage_case()
    assert (
        student.patch(
            "/api/v1/me/profile",
            json={"revision": 0, "basic": {"displayName": "私密姓名"}},
        ).status_code
        == 200
    )
    response = preview_stage(coach, identifier, relation)
    assert response.status_code == 200, response.text
    preview = response.json()
    basis = preview["payload"]
    progress = coach.get(f"/api/v1/students/{identifier}/progress").json()
    assert basis["progress"] == progress
    assert basis["samples"]["trainingDaysWithValidSets"] == 0
    assert basis["samples"]["nutritionDaysWithActual"] == 0
    assert len(basis["missing"]["trainingDaysWithoutValidSets"]) == 7
    assert len(basis["missing"]["nutritionDaysWithoutActual"]) == 7
    assert basis["goals"] == []
    serialized = json.dumps(basis, ensure_ascii=False)
    for excluded in (
        identifier,
        relation["id"],
        "私密姓名",
        "messages",
        "photos",
        "privateNote",
    ):
        assert excluded not in serialized
    assert preview["state"] == "preview"
    assert (
        student.post(
            f"/api/v1/students/{identifier}/stage-previews",
            json={"relationshipId": relation["id"], "days": 7},
        ).status_code
        == 403
    )


def test_explicit_sample_review_creates_only_new_private_draft_with_persisted_origin():
    from uuid import uuid4

    student, identifier, coach, relation = stage_case()
    preview = preview_stage(coach, identifier, relation).json()
    response = coach.post(
        f"/api/v1/stage-reviews/{preview['id']}/generate",
        json={"mode": "sample", "dataConsent": "fictional"},
        headers={"Idempotency-Key": str(uuid4())},
    )
    assert response.status_code == 200, response.text
    review = response.json()
    assert review["state"] == "ready"
    assert review["model"] == "prebuilt-sample" and review["mode"] == "sample"
    assert review["proposal"]["findings"][0]["basisKey"] == "training"
    assert review["payload"] == preview["payload"]
    path = f"/api/v1/stage-reviews/{review['id']}/drafts"
    initial = coach.post(path, json={"adjustmentIndex": 0, "safetyConfirmed": False})
    assert initial.status_code == 201, initial.text
    assert initial.json()["publishedVersionId"] is None
    body = {"adjustmentIndex": 0, "safetyConfirmed": True}
    response = coach.post(path, json=body)
    assert response.status_code == 201, response.text
    draft = response.json()
    assert draft["publishedVersionId"] is None
    assert draft["content"] == {"sessions": []}
    assert draft["origin"]["reviewId"] == review["id"]
    assert (
        draft["origin"]["instruction"]
        == review["proposal"]["adjustments"][0]["instruction"]
    )
    assert coach.get(f"/api/v1/drafts/{draft['id']}").json() == draft
    assert coach.post(path, json=body).json()["id"] == draft["id"]
    assert student.get(f"/api/v1/drafts/{draft['id']}").status_code == 403
    assert student.get(f"/api/v1/stage-reviews/{review['id']}").status_code == 403


def test_backfilled_actuals_and_current_relation_basis_exclude_old_coach_plans():
    from test_plans import confirm, training_case
    from test_progress import save_planned

    student, identifier, old_coach, draft, relation = training_case()
    version = confirm(old_coach, draft).json()
    save_planned(student, version["workouts"][0], "completed")
    ended = student.post(
        f"/api/v1/relationships/{relation['id']}/end", json={"confirm": True}
    )
    assert ended.status_code == 204, ended.text
    coach, _, _ = account("coach")
    current = connect(coach, student)
    preview = preview_stage(coach, identifier, current).json()
    progress = preview["payload"]["progress"]
    assert progress["training"]["today"]["actual"]["savedSets"] == 2
    assert progress["training"]["today"]["plan"]["scheduled"] == 0
    assert preview_stage(old_coach, identifier, relation).status_code == 404
    assert old_coach.get(f"/api/v1/stage-reviews/{preview['id']}").status_code == 404
    assert (
        account("admin")[0].get(f"/api/v1/stage-reviews/{preview['id']}").status_code
        == 403
    )


def test_changed_basis_is_flagged_and_cannot_create_adjustment_draft():
    from uuid import uuid4

    from test_plans import today
    from test_stage_provider import generate_stage

    student, identifier, coach, relation = stage_case()
    preview = preview_stage(coach, identifier, relation).json()
    review = generate_stage(coach, preview, "sample").json()
    result = student.post(
        f"/api/v1/students/{identifier}/goals",
        headers={"Idempotency-Key": str(uuid4())},
        json={
            "primaryGoal": "建立新目标",
            "startsOn": today(),
            "expectedCurrentId": None,
        },
    )
    assert result.status_code == 201, result.text
    refreshed = coach.get(f"/api/v1/stage-reviews/{review['id']}").json()
    assert refreshed["conflicts"][0]["code"] == "AI_INPUT_CHANGED"
    response = coach.post(
        f"/api/v1/stage-reviews/{review['id']}/drafts",
        json={"adjustmentIndex": 0, "safetyConfirmed": True},
    )
    assert response.status_code == 409 and response.json()["code"] == "AI_INPUT_CHANGED"


def test_stage_sample_count_explicitly_includes_today_but_past_rates_do_not():
    from test_plans import confirm, training_case
    from test_progress import save_planned

    student, identifier, coach, draft, relation = training_case()
    slot = confirm(coach, draft).json()["workouts"][0]
    save_planned(student, slot, "completed")
    result = preview_stage(coach, identifier, relation).json()["payload"]
    assert result["samples"]["includesToday"] is True
    assert result["samples"]["trainingDaysWithValidSets"] == 1
    assert result["progress"]["training"]["ended"]["actual"]["savedSets"] == 0
    assert result["progress"]["training"]["today"]["actual"]["savedSets"] == 2


def test_two_sessions_create_one_adjustment_draft_under_student_lock():
    from concurrent.futures import ThreadPoolExecutor
    from threading import Barrier

    from fastapi.testclient import TestClient
    from test_profiles import HEADERS
    from test_stage_provider import generate_stage

    from app.main import app

    _, identifier, coach, relation = stage_case()
    preview = preview_stage(coach, identifier, relation).json()
    review = generate_stage(coach, preview, "sample").json()
    gate = Barrier(2)

    def send(_):
        with TestClient(app, headers=HEADERS) as client:
            client.cookies.update(coach.cookies)
            gate.wait(timeout=10)
            return client.post(
                f"/api/v1/stage-reviews/{review['id']}/drafts",
                json={"adjustmentIndex": 1, "safetyConfirmed": True},
            )

    with ThreadPoolExecutor(2) as pool:
        responses = list(pool.map(send, range(2)))
    assert [r.status_code for r in responses] == [201, 201]
    assert responses[0].json()["id"] == responses[1].json()["id"]
    assert responses[0].json()["content"] == {"days": []}


def test_month_review_persists_thirty_day_basis_and_origin_without_recounting():
    from test_stage_provider import generate_stage

    _, identifier, coach, relation = stage_case()
    preview = preview_stage(coach, identifier, relation, 30).json()
    assert preview["payload"]["progress"]["period"]["days"] == 30
    assert len(preview["payload"]["missing"]["nutritionDaysWithoutActual"]) == 30
    review = generate_stage(coach, preview, "sample").json()
    assert (
        coach.get(f"/api/v1/stage-reviews/{review['id']}").json()["payload"]
        == preview["payload"]
    )
    response = coach.post(
        f"/api/v1/stage-reviews/{review['id']}/drafts",
        json={"adjustmentIndex": 1, "safetyConfirmed": True},
    )
    assert response.status_code == 201, response.text
    origin = response.json()["origin"]
    assert origin["periodStart"] == preview["payload"]["progress"]["period"]["start"]
    assert origin["periodEnd"] == preview["payload"]["progress"]["period"]["end"]
