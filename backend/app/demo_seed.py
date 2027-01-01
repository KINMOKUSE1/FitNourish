"""Build fictional history through public HTTP workflows; never clear existing data.

Only this CLI process controls its external business clock during historical
delivery. The running API has no clock override or seeding endpoint.
"""

import argparse
import json
import subprocess
import sys
from contextlib import contextmanager
from datetime import UTC, datetime, timedelta
from io import BytesIO
from pathlib import Path
from uuid import uuid4
from zoneinfo import ZoneInfo

from fastapi.testclient import TestClient
from PIL import Image

from app import business_time
from app.config import Settings
from app.main import app


@contextmanager
def historical_delivery(day):
    original = business_time.datetime

    class DeliveryClock(datetime):
        @classmethod
        def now(cls, tz=None):
            point = datetime.combine(day, datetime.min.time(), UTC) + timedelta(hours=4)
            return point.astimezone(tz) if tz else point.replace(tzinfo=None)

    business_time.datetime = DeliveryClock
    try:
        with business_time.historical_day(day):
            yield
    finally:
        business_time.datetime = original


def request(client, method, path, *, status=200, **kwargs):
    response = client.request(method, "/api/v1" + path, **kwargs)
    if response.status_code != status:
        raise RuntimeError(
            f"{method} {path}: {response.status_code} {response.text[:1000]}"
        )
    return response.json()


def keyed():
    return {"Idempotency-Key": str(uuid4())}


def deliver(coach, draft):
    preview = request(
        coach,
        "POST",
        f"/drafts/{draft['id']}/preview",
        json={
            "draftRevision": draft["revision"],
            "effectiveFrom": draft["startsOn"],
        },
    )
    if not preview["previewId"]:
        raise RuntimeError(f"Demo delivery blocked: {preview['conflicts']}")
    return request(
        coach,
        "POST",
        f"/drafts/{draft['id']}/deliver",
        status=201,
        headers=keyed(),
        json={"previewId": preview["previewId"], "draftRevision": draft["revision"]},
    )


def build_demo():
    now = datetime.now(ZoneInfo("Asia/Shanghai"))
    today = now.date()
    start = today - timedelta(days=4)
    stamp = uuid4().hex[:12]
    password = "DemoOnly65!" + uuid4().hex[:12]
    credentials = {
        key: {"email": f"demo-{stamp}-{key}@example.com", "password": password}
        for key in ("admin", "coachA", "coachB", "student", "outsider")
    }
    admin = subprocess.run(
        [
            sys.executable,
            "-m",
            "app.bootstrap_admin",
            "--email",
            credentials["admin"]["email"],
            "--password-stdin",
        ],
        input=f"{password}\n{password}\n",
        text=True,
        capture_output=True,
        timeout=30,
    )
    if admin.returncode:
        raise RuntimeError("Demo administrator provisioning failed")
    origin = Settings().trusted_origins[0]
    clients, actors = {}, {}
    for key, login in credentials.items():
        client = TestClient(
            app,
            base_url=origin,
            headers={"Origin": origin, "X-FitNourish-Request": "web"},
        )
        clients[key] = client
        role = "coach" if key.startswith("coach") else "student"
        if key != "admin":
            request(
                client, "POST", "/accounts", status=201, json={**login, "role": role}
            )
        actors[key] = request(
            client, "POST", "/sessions", json={**login, "remember": False}
        )
    coach, student, admin = clients["coachA"], clients["student"], clients["admin"]
    identifier = actors["student"]["id"]
    for key, label in (("coachA", "演示教练甲"), ("coachB", "演示教练乙")):
        request(
            clients[key],
            "PUT",
            "/me/coach-profile",
            json={"displayName": label, "introduction": "仅使用虚构教学数据"},
        )
    invitation = request(
        coach,
        "POST",
        "/invitations",
        status=201,
        json={"expiresAt": (now + timedelta(days=1)).isoformat()},
    )
    relation = request(
        student,
        "POST",
        "/invitations/accept",
        status=201,
        headers=keyed(),
        json={"code": invitation["code"], "expectedRelationshipId": None},
    )
    request(
        student,
        "PATCH",
        "/me/profile",
        json={
            "revision": 0,
            "basic": {
                "displayName": "虚构学员小明",
                "birthDate": "2000-01-01",
                "sex": "male",
                "heightCm": 175,
            },
            "training": {
                "experience": "beginner",
                "daysPerWeek": 3,
                "sessionMinutes": 45,
                "location": "家中",
                "equipment": "哑铃",
                "activityLevel": "light",
            },
            "diet": {"dietType": "普通饮食", "mealsPerDay": 3, "allergies": "none"},
            "health": {"status": "none"},
        },
    )

    def measure(value, moment):
        return request(
            student,
            "POST",
            f"/students/{identifier}/measurements",
            status=201,
            headers=keyed(),
            json={
                "metric": "weight_kg",
                "value": value,
                "measuredAt": moment.isoformat(),
            },
        )

    measure(
        80,
        datetime.combine(start, datetime.min.time(), ZoneInfo("Asia/Shanghai"))
        + timedelta(hours=12),
    )
    request(
        student,
        "POST",
        f"/students/{identifier}/goals",
        status=201,
        headers=keyed(),
        json={
            "primaryGoal": "提升体能与记录习惯",
            "targetWeightKg": 70,
            "startsOn": start.isoformat(),
            "deadline": (today + timedelta(days=30)).isoformat(),
            "expectedCurrentId": None,
        },
    )
    exercise = request(
        admin,
        "POST",
        "/admin/library/exercises",
        status=201,
        headers=keyed(),
        json={
            "name": f"虚构哑铃动作-{stamp}",
            "bodyPart": "全身",
            "equipment": "哑铃",
            "measureKind": "weighted_reps",
            "instructions": "仅供软件演示，不是真实训练建议",
            "isDemo": True,
        },
    )
    food = request(
        admin,
        "POST",
        "/admin/library/foods",
        status=201,
        headers=keyed(),
        json={
            "name": f"虚构示例食物-{stamp}",
            "category": "主食",
            "state": "cooked",
            "unit": "per_100g",
            "energyKcal": 120,
            "proteinG": 5,
            "fatG": 4,
            "carbohydrateG": 16,
            "source": "自编教学样例",
            "isDemo": True,
        },
    )
    sets = [{"kg": 40, "reps": 10}, {"kg": 45, "reps": 8}, {"kg": 50, "reps": 6}]
    with historical_delivery(start):
        common = {
            "relationshipId": relation["id"],
            "startsOn": start.isoformat(),
            "endsOn": (today + timedelta(days=2)).isoformat(),
        }
        training = request(
            coach,
            "POST",
            f"/students/{identifier}/drafts",
            status=201,
            headers=keyed(),
            json={
                **common,
                "kind": "training",
                "name": "演示训练计划",
                "content": {
                    "sessions": [
                        {
                            "title": f"训练{index + 1}",
                            "day": day.isoformat(),
                            "exercises": [
                                {
                                    "exerciseVersionId": exercise["versionId"],
                                    "sets": sets,
                                }
                            ],
                        }
                        for index, day in enumerate(
                            [
                                start,
                                start + timedelta(days=2),
                                start + timedelta(days=3),
                                today,
                                today + timedelta(days=1),
                            ]
                        )
                    ]
                },
            },
        )
        training_version = deliver(coach, training)
        nutrition = request(
            coach,
            "POST",
            f"/students/{identifier}/drafts",
            status=201,
            headers=keyed(),
            json={
                **common,
                "kind": "nutrition",
                "name": "演示营养计划",
                "content": {
                    "days": [
                        {
                            "day": day.isoformat(),
                            "targets": {
                                "energyKcal": 180,
                                "proteinG": 7.5,
                                "fatG": 6,
                                "carbohydrateG": 24,
                            },
                            "meals": [
                                {
                                    "name": "示例午餐",
                                    "items": [
                                        {
                                            "foodVersionId": food["versionId"],
                                            "grams": 200,
                                        }
                                    ],
                                }
                            ],
                        }
                        for day in (
                            start + timedelta(days=1),
                            start + timedelta(days=3),
                            today,
                            today + timedelta(days=1),
                        )
                    ]
                },
            },
        )
        nutrition_version = deliver(coach, nutrition)
    logs = []
    for index, slot in enumerate(training_version["workouts"][:3]):
        log = request(
            student,
            "POST",
            "/workouts",
            status=201,
            headers=keyed(),
            json={"slotId": slot["id"], "performedOn": slot["day"]},
        )
        for number, target in enumerate(sets[:2] if index == 0 else sets, 1):
            log = request(
                student,
                "PUT",
                f"/workouts/{log['id']}/exercises/1/sets/{number}",
                headers=keyed(),
                json={
                    "revision": log["revision"],
                    "exerciseVersionId": exercise["versionId"],
                    "mode": "weighted",
                    **target,
                },
            )
        logs.append(
            request(
                student,
                "PATCH",
                f"/workouts/{log['id']}/status",
                json={
                    "revision": log["revision"],
                    "status": "partial" if index == 0 else "completed",
                    "notes": "虚构教学记录",
                },
            )
        )
    planned = nutrition_version["days"][0]
    meal = request(
        student,
        "PUT",
        f"/meals/{uuid4()}",
        headers=keyed(),
        json={
            "revision": 0,
            "mealSlotId": planned["meals"][0]["id"],
            "eatenOn": planned["day"],
            "name": "示例午餐",
            "status": "recorded",
            "items": [{"foodVersionId": food["versionId"], "grams": 150}],
        },
    )
    day = request(
        student, "GET", f"/students/{identifier}/nutrition-days/{planned['day']}"
    )
    request(
        student,
        "PUT",
        f"/me/nutrition-days/{planned['day']}/confirmation",
        json={"basis": day["basis"]},
    )
    measure(76, now - timedelta(minutes=1))
    measure(78, now - timedelta(days=2))
    image = BytesIO()
    Image.new("RGB", (240, 320), "#b6e5bc").save(image, format="PNG")
    photo = request(
        student,
        "POST",
        f"/students/{identifier}/photos",
        status=201,
        headers=keyed(),
        data={"takenOn": today.isoformat(), "angle": "front"},
        files={"file": ("fictional-demo.png", image.getvalue(), "image/png")},
    )
    report = request(student, "GET", f"/students/{identifier}/progress")
    goal = request(student, "GET", f"/students/{identifier}/goals")
    if (
        report["training"]["ended"]["plan"]["completionRate"] != 66.7
        or goal["summary"]["progressPercent"] != 40
    ):
        raise RuntimeError("Demo acceptance basis did not match the worked examples")
    return {
        "source": "fictional-demo",
        "createdAt": now.isoformat(),
        "accounts": credentials,
        "actors": actors,
        "studentId": identifier,
        "relationshipId": relation["id"],
        "trainingVersionId": training_version["id"],
        "nutritionVersionId": nutrition_version["id"],
        "trainingDraftId": training["id"],
        "nutritionDraftId": nutrition["id"],
        "workoutIds": [log["id"] for log in logs],
        "mealId": meal["id"],
        "photoId": photo["id"],
        "exercise": exercise,
        "food": food,
        "evidence": {
            "partialVolumeKg": 760,
            "trainingPastCompletionRate": 66.7,
            "goalProgressPercent": 40,
            "nutritionComplete": "1/2",
            "nutritionInRange": "1/1",
        },
    }


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--output", type=Path, required=True)
    args = parser.parse_args()
    if args.output.exists():
        print("Output already exists; no data changed.", file=sys.stderr)
        return 1
    data = build_demo()
    args.output.parent.mkdir(parents=True, exist_ok=True)
    with args.output.open("x", encoding="utf-8") as file:
        json.dump(data, file, ensure_ascii=False, indent=2)
        file.write("\n")
    print(f"Fictional demo created. Local credentials and references: {args.output}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
