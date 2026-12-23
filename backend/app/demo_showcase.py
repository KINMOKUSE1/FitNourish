"""Add fictional showcase students through public workflows without deleting data."""

import argparse
import copy
import json
import secrets
from datetime import datetime, timedelta
from pathlib import Path
from uuid import uuid4
from zoneinfo import ZoneInfo

from fastapi.testclient import TestClient

from app.config import Settings
from app.demo_seed import deliver, historical_delivery, keyed, request
from app.main import app

NAMES = ["周宁", "许韵", "苏晚", "方辰", "陈晨"]


def build_showcase(source, count):
    if source.get("source") != "fictional-demo":
        raise ValueError("Use a fictional app.demo_seed output as the source")
    origin = Settings().trusted_origins[0]
    now = datetime.now(ZoneInfo("Asia/Shanghai"))
    today, start = now.date(), now.date() - timedelta(days=4)

    def client(login):
        session = TestClient(
            app,
            base_url=origin,
            headers={"Origin": origin, "X-FitNourish-Request": "web"},
        )
        request(session, "POST", "/sessions", json={**login, "remember": False})
        return session

    coach = client(source["accounts"]["coachA"])
    admin = client(source["accounts"]["admin"])
    primary = client(source["accounts"]["student"])
    profile = request(primary, "GET", "/me/profile")
    result = copy.deepcopy(source)
    students = result.setdefault("showcaseStudents", [])
    offset = len(students)
    if not 1 <= count <= len(NAMES) - offset:
        raise ValueError("Choose a count within the five available showcase names")
    resources = result.setdefault("showcaseExercises", [])
    if not resources:
        for name, part, kg in [
            ("杠铃深蹲", "下肢", 40),
            ("罗马尼亚硬拉", "下肢", 35),
            ("哑铃划船", "背部", 12),
            ("站姿提踵", "下肢", 20),
        ]:
            exercise = request(
                admin,
                "POST",
                "/admin/library/exercises",
                status=201,
                headers=keyed(),
                json={
                    "name": "[演示] " + name,
                    "bodyPart": part,
                    "equipment": "杠铃或哑铃",
                    "measureKind": "weighted_reps",
                    "instructions": "虚构软件演示数据，不是真实训练处方。",
                    "isDemo": True,
                },
            )
            resources.append({"versionId": exercise["versionId"], "kg": kg})
    for index in range(offset, offset + count):
        login = {
            "email": f"showcase-{uuid4().hex[:10]}@example.com",
            "password": "DemoOnly!" + secrets.token_hex(10),
        }
        student = TestClient(
            app,
            base_url=origin,
            headers={"Origin": origin, "X-FitNourish-Request": "web"},
        )
        account = request(
            student, "POST", "/accounts", status=201, json={**login, "role": "student"}
        )
        request(student, "POST", "/sessions", json={**login, "remember": False})
        name = "演示 · " + NAMES[index]
        body = {
            key: copy.deepcopy(profile[key])
            for key in ("basic", "goal", "training", "diet", "health")
        }
        body["basic"]["displayName"] = name
        if index == 4:
            body["training"]["daysPerWeek"] = None
        request(
            student,
            "PATCH",
            "/me/profile",
            json={"revision": 0, "resumeStep": "health", **body},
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
        identifier = account["id"]
        entry = {
            "name": name,
            "account": login,
            "studentId": identifier,
            "relationshipId": relation["id"],
        }
        students.append(entry)
        if index < 4:
            training_days = [
                start,
                start + timedelta(days=2),
                today,
                today + timedelta(days=2),
            ]
            sets = [
                {"kg": e["kg"], "reps": 10, "restSeconds": 90} for e in resources[:3]
            ]
            with historical_delivery(start):
                common = {
                    "relationshipId": relation["id"],
                    "startsOn": start.isoformat(),
                    "endsOn": (today + timedelta(days=3)).isoformat(),
                }
                draft = request(
                    coach,
                    "POST",
                    f"/students/{identifier}/drafts",
                    status=201,
                    headers=keyed(),
                    json={
                        **common,
                        "kind": "training",
                        "name": "演示 · 基础力量周计划",
                        "content": {
                            "sessions": [
                                {
                                    "title": [
                                        "下肢力量 A",
                                        "背部力量",
                                        "全身力量",
                                        "下肢力量 B",
                                    ][j],
                                    "day": day.isoformat(),
                                    "exercises": [
                                        {
                                            "exerciseVersionId": e["versionId"],
                                            "sets": [sets[k]] * 3,
                                        }
                                        for k, e in enumerate(resources[:3])
                                    ],
                                }
                                for j, day in enumerate(training_days)
                            ]
                        },
                    },
                )
                version = deliver(coach, draft)
                nutrition = request(
                    coach,
                    "POST",
                    f"/students/{identifier}/drafts",
                    status=201,
                    headers=keyed(),
                    json={
                        **common,
                        "kind": "nutrition",
                        "name": "演示 · 日常餐次安排",
                        "content": {
                            "days": [
                                {
                                    "day": day.isoformat(),
                                    "targets": {
                                        "energyKcal": 1800,
                                        "proteinG": 120,
                                        "fatG": 60,
                                        "carbohydrateG": 195,
                                    },
                                    "meals": [
                                        {
                                            "name": label,
                                            "items": [
                                                {
                                                    "foodVersionId": source["food"][
                                                        "versionId"
                                                    ],
                                                    "grams": 150 if j == 0 else 200,
                                                }
                                            ],
                                        }
                                        for label in ("午餐", "晚餐")
                                    ],
                                }
                                for j, day in enumerate(training_days)
                            ]
                        },
                    },
                )
                nutrition_version = deliver(coach, nutrition)
            entry.update(
                trainingVersionId=version["id"],
                nutritionVersionId=nutrition_version["id"],
            )
            slots = [
                workout
                for workout in version["workouts"]
                if workout["day"] <= today.isoformat()
            ]
            logs = []
            for j, workout in enumerate(slots[: index % 3 + 1]):
                log = request(
                    student,
                    "POST",
                    "/workouts",
                    status=201,
                    headers=keyed(),
                    json={"slotId": workout["id"], "performedOn": workout["day"]},
                )
                for number in range(1, 3 if index == 0 else 4):
                    log = request(
                        student,
                        "PUT",
                        f"/workouts/{log['id']}/exercises/1/sets/{number}",
                        headers=keyed(),
                        json={
                            "revision": log["revision"],
                            "mode": "weighted",
                            "exerciseVersionId": resources[0]["versionId"],
                            "kg": 40 + index * 2,
                            "reps": 10,
                        },
                    )
                if j == 0:
                    log = request(
                        student,
                        "PATCH",
                        f"/workouts/{log['id']}/status",
                        json={
                            "revision": log["revision"],
                            "status": "partial",
                            "notes": "演示记录，已完成部分动作。",
                        },
                    )
                logs.append(log["id"])
            entry["workoutIds"] = logs
            meal_day = nutrition_version["days"][0]
            meal = request(
                student,
                "PUT",
                f"/meals/{uuid4()}",
                headers=keyed(),
                json={
                    "revision": 0,
                    "mealSlotId": meal_day["meals"][0]["id"],
                    "eatenOn": meal_day["day"],
                    "name": "演示午餐",
                    "status": "recorded",
                    "items": [
                        {"foodVersionId": source["food"]["versionId"], "grams": 150}
                    ],
                },
            )
            entry["mealId"] = meal["id"]
            conversation = request(
                student,
                "POST",
                "/conversations",
                status=201,
                json={"workoutLogId": logs[0]},
            )
        else:
            conversation = request(
                student,
                "POST",
                "/conversations",
                status=201,
                json={"relationshipId": relation["id"]},
            )
        request(
            student,
            "POST",
            f"/conversations/{conversation['id']}/messages",
            status=201,
            json={
                "clientMessageId": str(uuid4()),
                "body": [
                    "最后一组有些吃力，下次保持这个重量可以吗？",
                    "今天已经完成了第一部分训练。",
                    "午餐实际吃了 150 克，已经修改记录。",
                    "这周想了解一下下一次训练安排。",
                    "刚加入，还在补充训练条件。",
                ][index],
            },
        )
    return result


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--source", type=Path, required=True)
    parser.add_argument("--output", type=Path, required=True)
    parser.add_argument("--count", type=int, default=5)
    args = parser.parse_args()
    if args.output.exists():
        raise SystemExit("Output already exists; no data changed")
    data = build_showcase(
        json.loads(args.source.read_text(encoding="utf-8")), args.count
    )
    args.output.parent.mkdir(parents=True, exist_ok=True)
    with args.output.open("x", encoding="utf-8") as file:
        json.dump(data, file, ensure_ascii=False, indent=2)
        file.write("\n")
    print(f"Showcase data created. Local account references: {args.output}")


if __name__ == "__main__":
    main()
