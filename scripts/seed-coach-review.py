"""Populate fictional learners in the dedicated local review database.

Uses the existing HTTP workflows through an in-process ASGI client. This is
data creation, not a test runner. Preserve original profile answers and never
clear existing plans or records. Local account references remain in .local.
"""

import hashlib
import json
import os
import secrets
import sys
from datetime import UTC, datetime, timedelta
from io import BytesIO
from pathlib import Path
from uuid import UUID, uuid4
from zoneinfo import ZoneInfo

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "backend"))
from fastapi.testclient import TestClient
from PIL import Image, ImageDraw
from sqlalchemy import update
from sqlalchemy.orm import Session

from app.auth import get_engine
from app.demo_seed import historical_delivery
from app.main import app
from app.models import Account, LoginSession

ROOT = Path(__file__).resolve().parents[1]
META = ROOT / ".local/demo.json"
OUT = ROOT / ".local/review-population.json"
if "127.0.0.1:55478/postgres" not in os.environ.get("DATABASE_URL", ""):
    raise SystemExit("Use only the dedicated local review database on port 55478.")
demo = json.loads(META.read_text("utf8"))
origin = "http://127.0.0.78:5178"
today = datetime.now(ZoneInfo("Asia/Shanghai")).date()
saved = json.loads(OUT.read_text("utf8")) if OUT.exists() else {"students": {}}
sessions = []


def persist():
    OUT.write_text(json.dumps(saved, ensure_ascii=False, indent=2), encoding="utf8")


def client(actor):
    token = secrets.token_urlsafe(32)
    digest = hashlib.sha256(token.encode()).hexdigest()
    with Session(get_engine()) as db:
        account = db.get(Account, UUID(str(actor)))
        if not account or not account.email_key.endswith(
            ("@example.com", "@example.test")
        ):
            raise RuntimeError("Only fictional example accounts are eligible")
        db.add(
            LoginSession(
                account_id=account.id,
                token_digest=digest,
                expires_at=datetime.now(UTC) + timedelta(hours=2),
                remember=False,
            )
        )
        db.commit()
    sessions.append(digest)
    c = TestClient(
        app, base_url=origin, headers={"Origin": origin, "X-FitNourish-Request": "web"}
    )
    c.cookies.set("fn_session", token)
    return c


def req(c, method, path, **kw):
    kw.setdefault("headers", {"Idempotency-Key": str(uuid4())})
    r = c.request(method, "/api/v1" + path, **kw)
    if r.status_code >= 300:
        raise RuntimeError(f"{method} {path}: {r.status_code} {r.text[:450]}")
    return r.json() if r.content else None


def pages(c, path):
    result = []
    cursor = None
    while True:
        p = req(c, "GET", path, params={"cursor": cursor} if cursor else {})
        result.extend(p["items"])
        cursor = p.get("nextCursor")
        if not cursor:
            return result


def deliver(c, draft):
    p = req(
        c,
        "POST",
        f"/drafts/{draft['id']}/preview",
        json={"draftRevision": draft["revision"], "effectiveFrom": draft["startsOn"]},
    )
    if not p.get("previewId"):
        raise RuntimeError(str(p.get("conflicts")))
    return req(
        c,
        "POST",
        f"/drafts/{draft['id']}/deliver",
        json={"previewId": p["previewId"], "draftRevision": draft["revision"]},
    )


def sample_photo(index, angle, phase):
    im = Image.new("RGB", (600, 800), "#eeece6")
    d = ImageDraw.Draw(im)
    d.rounded_rectangle((20, 20, 580, 780), radius=16, outline="#d4d0c5", width=2)
    d.text((42, 45), "FITNOURISH / SIMULATED BODY CHECK", fill="#54534d")
    # An explicitly illustrative body study, never a photograph of a real student.
    cx = 300
    waist = 65 - phase * 3
    shoulder = 105
    if angle == "side":
        shoulder = 55
        waist = 48 - phase * 2
    d.ellipse((cx - 38, 105, cx + 38, 181), fill="#a8a497")
    d.rounded_rectangle((cx - 18, 170, cx + 18, 203), radius=10, fill="#a8a497")
    d.polygon(
        [
            (cx - shoulder, 205),
            (cx + shoulder, 205),
            (cx + waist, 365),
            (cx + 76, 424),
            (cx - 76, 424),
            (cx - waist, 365),
        ],
        fill="#434640",
    )
    d.line(
        [(cx - shoulder, 220), (cx - shoulder - 25, 320), (cx - shoulder - 30, 425)],
        fill="#a8a497",
        width=27,
    )
    d.line(
        [(cx + shoulder, 220), (cx + shoulder + 25, 320), (cx + shoulder + 30, 425)],
        fill="#a8a497",
        width=27,
    )
    d.polygon(
        [
            (cx - 76, 412),
            (cx + 76, 412),
            (cx + 64, 505),
            (cx + 8, 505),
            (cx, 452),
            (cx - 8, 505),
            (cx - 64, 505),
        ],
        fill="#666859",
    )
    for x in (cx - 39, cx + 39):
        d.line([(x, 490), (x, 603), (x - 3, 704)], fill="#a8a497", width=40)
        d.rounded_rectangle((x - 26, 691, x + 22, 720), radius=10, fill="#434640")
    for y in range(235, 680, 65):
        d.line((65, y, 95, y), fill="#c9c4b7", width=2)
    d.text(
        (42, 746),
        f"{angle.upper()}   /   CHECK-IN {phase + 1}   /   ILLUSTRATION",
        fill="#54534d",
    )
    b = BytesIO()
    im.save(b, "PNG")
    return b.getvalue()


try:
    coach = client(demo["actors"]["coachA"]["id"])
    admin = client(demo["actors"]["admin"]["id"])
    if "exercises" not in saved:
        saved["exercises"] = [
            req(
                admin,
                "POST",
                "/admin/library/exercises",
                json={
                    "name": name,
                    "bodyPart": part,
                    "equipment": equipment,
                    "measureKind": "weighted_reps",
                    "instructions": instruction,
                    "isDemo": True,
                },
            )
            for name, part, equipment, instruction in [
                ("哑铃高脚杯深蹲", "腿部", "哑铃", "保持动作稳定，按计划完成组次。"),
                ("哑铃卧推", "胸部", "哑铃", "平稳控制下放和推起。"),
                ("坐姿划船", "背部", "绳索", "保持躯干稳定，控制回程。"),
                ("罗马尼亚硬拉", "后侧链", "哑铃", "控制动作幅度。"),
                ("哑铃肩推", "肩部", "哑铃", "根据当日状态调整。"),
            ]
        ]
        saved["foods"] = [
            req(
                admin,
                "POST",
                "/admin/library/foods",
                json={
                    "name": name,
                    "category": cat,
                    "state": "cooked",
                    "unit": "per_100g",
                    "energyKcal": en,
                    "proteinG": pr,
                    "fatG": fa,
                    "carbohydrateG": ca,
                    "source": "本地模拟食物数据",
                    "isDemo": True,
                },
            )
            for name, cat, en, pr, fa, ca in [
                ("燕麦粥", "谷物", 110, 4, 2, 19),
                ("鸡胸肉", "肉类", 165, 31, 3.6, 0),
                ("糙米饭", "谷物", 116, 2.6, 0.9, 24),
                ("西兰花", "蔬菜", 35, 2.8, 0.4, 7),
                ("原味酸奶", "乳制品", 72, 5, 3, 6),
                ("三文鱼", "鱼类", 208, 20, 13, 0),
            ]
        ]
        persist()
    relations = [r for r in pages(coach, "/relationships") if not r.get("endedAt")]
    for i, r in enumerate(relations):
        sid = r["studentId"]
        rid = r["id"]
        if sid in saved["students"]:
            continue
        student = client(sid)
        profile = req(student, "GET", "/me/profile")
        original = {
            k: profile[k] for k in ("basic", "goal", "training", "diet", "health")
        }
        complete = {k: dict(v) for k, v in original.items()}
        defaults = {
            "basic": {
                "displayName": f"演示学员{i + 1:02d}",
                "birthDate": "1996-05-12",
                "sex": "male",
                "heightCm": 172 + i % 12,
            },
            "goal": {"primaryGoal": "提升力量与日常精力"},
            "training": {
                "experience": "beginner",
                "daysPerWeek": 3,
                "sessionMinutes": 50,
                "location": "健身房",
                "activityLevel": "moderate",
            },
            "diet": {"dietType": "均衡饮食", "mealsPerDay": 3, "allergies": "none"},
            "health": {"status": "none"},
        }
        for group, values in defaults.items():
            for key, value in values.items():
                if complete[group].get(key) is None or complete[group].get(key) == "":
                    complete[group][key] = value
        req(
            student,
            "PATCH",
            "/me/profile",
            json={
                "revision": profile["revision"],
                **{
                    k: v
                    for k, v in complete.items()
                    if k != "goal" or not profile.get("currentGoalId")
                },
            },
        )
        versions = pages(coach, f"/students/{sid}/plan-versions")
        made = []
        try:
            if not versions:
                start = today - timedelta(days=14)
                end = today + timedelta(days=7)
                weights = 12.0 + (i % 6) * 4
                sessions_content = []
                for j in range(0, 22, 2):
                    day = start + timedelta(days=j)
                    sessions_content.append(
                        {
                            "day": str(day),
                            "title": ["下肢力量 · A", "上肢推拉 · B", "全身基础 · C"][
                                j % 3
                            ],
                            "exercises": [
                                {
                                    "exerciseVersionId": saved["exercises"][
                                        (j + k) % 5
                                    ]["versionId"],
                                    "sets": [
                                        {"kg": weights, "reps": 10, "restSeconds": 75}
                                        for _ in range(3)
                                    ],
                                }
                                for k in range(3)
                            ],
                        }
                    )
                meals = []
                for name, pairs in [
                    ("早餐", [(0, 300), (4, 200)]),
                    ("午餐", [(1, 150), (2, 250), (3, 180)]),
                    ("晚餐", [(5, 150), (2, 200), (3, 200)]),
                ]:
                    meals.append(
                        {
                            "name": name,
                            "items": [
                                {
                                    "foodVersionId": saved["foods"][f]["versionId"],
                                    "grams": g,
                                }
                                for f, g in pairs
                            ],
                        }
                    )
                with historical_delivery(start):
                    for kind, content, name in [
                        (
                            "training",
                            {"sessions": sessions_content},
                            "力量基础 · 第1阶段",
                        ),
                        (
                            "nutrition",
                            {
                                "days": [
                                    {
                                        "day": str(start + timedelta(days=j)),
                                        "targets": {
                                            "energyKcal": 2200 + (i % 3) * 100,
                                            "proteinG": 140,
                                            "fatG": 70,
                                            "carbohydrateG": 250,
                                        },
                                        "meals": meals,
                                    }
                                    for j in range(22)
                                ]
                            },
                            "日常营养 · 均衡安排",
                        ),
                    ]:
                        draft = req(
                            coach,
                            "POST",
                            f"/students/{sid}/drafts",
                            json={
                                "relationshipId": rid,
                                "kind": kind,
                                "name": name,
                                "startsOn": str(start),
                                "endsOn": str(end),
                                "content": content,
                            },
                        )
                        made.append(deliver(coach, draft))
                training = next(v for v in made if v["kind"] == "training")
                for j, slot in enumerate(
                    w for w in training["workouts"] if w["day"] <= str(today)
                ):
                    if j % 5 == 4:
                        continue
                    log = req(
                        student,
                        "POST",
                        "/workouts",
                        json={"slotId": slot["id"], "performedOn": slot["day"]},
                    )
                    for ex in slot["exercises"]:
                        for number in range(1, 3 if j % 4 == 1 else 4):
                            log = req(
                                student,
                                "PUT",
                                f"/workouts/{log['id']}/exercises/{ex['exerciseOrder']}/sets/{number}",
                                json={
                                    "revision": log["revision"],
                                    "exerciseVersionId": ex["exerciseVersionId"],
                                    "mode": "weighted",
                                    "kg": weights,
                                    "reps": 10 - (j % 3),
                                },
                            )
                    req(
                        student,
                        "PATCH",
                        f"/workouts/{log['id']}/status",
                        json={
                            "revision": log["revision"],
                            "status": "partial" if j % 4 == 1 else "completed",
                            "notes": [
                                "训练完成，最后一组有挑战。",
                                "动作控制比上周稳定。",
                                "今天时间较短，完成主要动作。",
                            ][j % 3],
                        },
                    )
                nutrition = next(v for v in made if v["kind"] == "nutrition")
                for j, day in enumerate(
                    d for d in nutrition["days"] if d["day"] <= str(today)
                ):
                    if j % 6 == 5:
                        continue
                    for k, meal in enumerate(day["meals"]):
                        if j % 4 == 2 and k == 2:
                            continue
                        req(
                            student,
                            "PUT",
                            f"/meals/{uuid4()}",
                            json={
                                "revision": 0,
                                "mealSlotId": meal["id"],
                                "eatenOn": day["day"],
                                "name": meal["name"],
                                "status": "recorded",
                                "items": [
                                    {
                                        "foodVersionId": item["foodVersionId"],
                                        "grams": item["grams"]
                                        * (0.9 if j % 3 else 1.1),
                                    }
                                    for item in meal["items"]
                                ],
                            },
                        )
                    if j % 4 != 2:
                        summary = req(
                            student,
                            "GET",
                            f"/students/{sid}/nutrition-days/{day['day']}",
                        )
                        req(
                            student,
                            "PUT",
                            f"/me/nutrition-days/{day['day']}/confirmation",
                            json={"basis": summary["basis"]},
                        )
                req(
                    coach,
                    "POST",
                    f"/students/{sid}/drafts",
                    json={
                        "relationshipId": rid,
                        "kind": "training",
                        "name": "下一阶段 · 待编排",
                        "startsOn": str(today + timedelta(days=8)),
                        "endsOn": str(today + timedelta(days=21)),
                        "content": {
                            "sessions": [
                                {
                                    "day": str(today + timedelta(days=8)),
                                    "title": "力量进阶 · A",
                                    "exercises": sessions_content[0]["exercises"],
                                }
                            ]
                        },
                    },
                )
            for j in range(5):
                moment = datetime.now(UTC) - timedelta(days=14 - j * 3, hours=1)
                req(
                    student,
                    "POST",
                    f"/students/{sid}/measurements",
                    json={
                        "metric": "weight_kg",
                        "value": round(70 + i % 15 - j * 0.35, 1),
                        "measuredAt": moment.isoformat(),
                    },
                )
            photos = pages(student, f"/students/{sid}/photos")
            if len(photos) < 6:
                for phase, offset in enumerate((10, 1)):
                    for angle in ("front", "side", "back"):
                        p = req(
                            student,
                            "POST",
                            f"/students/{sid}/photos",
                            data={
                                "takenOn": str(today - timedelta(days=offset)),
                                "angle": angle,
                            },
                            files={
                                "file": (
                                    "simulated-body.png",
                                    sample_photo(i, angle, phase),
                                    "image/png",
                                )
                            },
                        )
                        req(student, "PUT", f"/photos/{p['id']}/grants/{rid}", json={})
            conv = req(coach, "POST", "/conversations", json={"relationshipId": rid})
            for actor, body in [
                (coach, "这周的训练安排已更新，先按日历中的 A / B 训练交替进行。"),
                (student, "收到。上次训练最后一组比较吃力，其他动作完成得比较顺。"),
                (coach, "先记录实际完成的重量和次数，下次训练前我们再一起看变化。"),
                (student, "好的，今天的午餐和训练也已经记录。"),
            ]:
                req(
                    actor,
                    "POST",
                    f"/conversations/{conv['id']}/messages",
                    json={"clientMessageId": str(uuid4()), "body": body},
                )
            if made:
                workout = req(student, "GET", f"/students/{sid}/workouts")
                if workout["items"]:
                    feedback = req(
                        coach,
                        "POST",
                        "/conversations",
                        json={
                            "relationshipId": rid,
                            "workoutLogId": workout["items"][0]["id"],
                        },
                    )
                    req(
                        coach,
                        "POST",
                        f"/conversations/{feedback['id']}/messages",
                        json={
                            "clientMessageId": str(uuid4()),
                            "body": (
                                "这次训练记录比较完整，下一次关注最后一组的完成情况。"
                            ),
                        },
                    )
            note = req(coach, "GET", f"/relationships/{rid}/private-note")
            if not note["body"]:
                req(
                    coach,
                    "PUT",
                    f"/relationships/{rid}/private-note",
                    json={
                        "revision": note["revision"],
                        "body": (
                            "日常工作时间较长，适合固定在晚间训练。关注训练连续性与饮食记录习惯。"
                        ),
                    },
                )
            saved["students"][sid] = {
                "name": profile["basic"].get("displayName"),
                "relationshipId": rid,
                "versionsCreated": [v["id"] for v in made],
            }
            persist()
            print(f"Populated {i + 1}/{len(relations)}", flush=True)
        finally:
            current = req(student, "GET", "/me/profile")
            req(
                student,
                "PATCH",
                "/me/profile",
                json={
                    "revision": current["revision"],
                    **{
                        k: v
                        for k, v in original.items()
                        if k != "goal" or not current.get("currentGoalId")
                    },
                },
            )

    # Seed reusable templates only when this coach has none.
    templates = pages(coach, "/workout-templates")
    if not templates:
        for title, indices in [
            ("下肢基础 · 45分钟", [0, 3, 2]),
            ("上肢推拉 · 50分钟", [1, 2, 4]),
            ("全身入门 · 40分钟", [0, 1, 2, 4]),
        ]:
            req(
                coach,
                "POST",
                "/workout-templates",
                json={
                    "name": title,
                    "content": {
                        "exercises": [
                            {
                                "exerciseVersionId": saved["exercises"][k]["versionId"],
                                "sets": [
                                    {"kg": 12.0, "reps": 10, "restSeconds": 75}
                                    for _ in range(3)
                                ],
                            }
                            for k in indices
                        ]
                    },
                },
            )
        print("Added 3 reusable workout templates", flush=True)
    # Add a sample goal only where the learner has no current stage.
    for i, r in enumerate(relations):
        student = client(r["studentId"])
        goals = req(student, "GET", f"/students/{r['studentId']}/goals")
        if goals.get("current"):
            continue
        profile = req(student, "GET", "/me/profile")
        measurements = pages(student, f"/students/{r['studentId']}/measurements")
        weights = sorted(
            [m for m in measurements if m["metric"] == "weight_kg"],
            key=lambda m: m["measuredAt"],
        )
        if not weights:
            continue
        baseline = weights[0]
        stage_start = baseline["measuredAt"][:10]
        target = round(float(baseline["value"]) - 4, 1)
        req(
            student,
            "POST",
            f"/students/{r['studentId']}/goals",
            json={
                "primaryGoal": profile["goal"].get("primaryGoal") or "力量与体能提升",
                "startsOn": stage_start,
                "deadline": str(today + timedelta(days=45)),
                "targetWeightKg": target,
                "otherGoals": "保持训练连续性，持续记录饮食",
                "expectedCurrentId": None,
            },
        )
        print(f"Added goal stage {i + 1}", flush=True)

finally:
    with Session(get_engine()) as db:
        db.execute(
            update(LoginSession)
            .where(LoginSession.token_digest.in_(sessions))
            .values(revoked_at=datetime.now(UTC))
        )
        db.commit()
