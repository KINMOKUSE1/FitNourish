# Standalone demo setup configures paths before application imports.
# ruff: noqa: E402
"""Append fictional conversations through the dedicated local demo API.
No tests are executed. Only newly created demo message timestamps are adjusted.
"""

import hashlib
import json
import os
import secrets
import sys
from datetime import UTC, datetime, timedelta
from pathlib import Path
from uuid import NAMESPACE_URL, UUID, uuid5

import httpx
from sqlalchemy import select, update
from sqlalchemy.orm import Session

ROOT = Path(__file__).resolve().parents[1]
password = (
    (ROOT / ".local/database.env").read_text(encoding="utf-8").strip().split("=", 1)[1]
)
os.environ["DATABASE_URL"] = (
    f"postgresql+psycopg://postgres:{password}@127.0.0.1:55478/postgres"
)
sys.path.insert(0, str(ROOT / "backend"))
from app.auth import get_engine
from app.messages.models import Message
from app.models import Account, LoginSession

META = json.loads((ROOT / ".local/demo.json").read_text(encoding="utf-8"))
JOURNAL = ROOT / ".local/review-messages.json"
saved = (
    json.loads(JOURNAL.read_text(encoding="utf-8"))
    if JOURNAL.exists()
    else {"conversations": {}}
)
sessions, clients = [], []
population = json.loads(
    (ROOT / ".local/review-population.json").read_text(encoding="utf-8")
)
allowed = {
    META["actors"]["coachA"]["id"],
    META["studentId"],
    *population["students"].keys(),
}
ORIGIN = "http://127.0.0.78:5178"
API = "http://127.0.0.1:8078/api/v1"


def client(actor):
    token = secrets.token_urlsafe(32)
    digest = hashlib.sha256(token.encode()).hexdigest()
    with Session(get_engine()) as db:
        account = db.get(Account, UUID(actor))
        if (
            actor not in allowed
            or not account
            or not account.email_key.endswith("@example.com")
        ):
            raise RuntimeError("Only fictional demo accounts may be populated.")
        db.add(
            LoginSession(
                account_id=account.id,
                token_digest=digest,
                expires_at=datetime.now(UTC) + timedelta(minutes=30),
                remember=False,
            )
        )
        db.commit()
    sessions.append(digest)
    session = httpx.Client(
        base_url=API + "/",
        headers={"Origin": ORIGIN, "X-FitNourish-Request": "web"},
        timeout=20,
        trust_env=False,
    )
    session.cookies.set("fn_session", token)
    clients.append(session)
    return session


def req(session, method, path, **kwargs):
    response = session.request(method, path.lstrip("/"), **kwargs)
    if response.status_code >= 300:
        raise RuntimeError(
            f"{method} {path}: {response.status_code} {response.text[:200]}"
        )
    return response.json()


def pages(session, path):
    rows, cursor = [], None
    while True:
        page = req(session, "GET", path, params={"cursor": cursor} if cursor else {})
        rows.extend(page["items"])
        cursor = page.get("nextCursor")
        if not cursor:
            return rows


DIALOGUES = {
    "张嘉树": [
        ("student", "这周有两天要加班，可以把周三的训练挪到周四晚上吗？"),
        ("coach", "可以先把你能训练的时间发我。周四和周六分别能留出多久？"),
        ("student", "周四大概 45 分钟，周六能有一小时。\n周五晚上想去攀岩。"),
        (
            "coach",
            "我先核对当前安排，再调整交付给你。你今天先按已收到的计划记录实际完成情况。",
        ),
        ("student", "好。上次坐姿划船前两组都做完了，第三组只做了 8 次。"),
        (
            "coach",
            (
                "那第三组就记实际的 8 次，不用为了对齐目标补写。训练备注里也留一下当时"
                "的感受。"
            ),
        ),
        ("student", "已经记好了。早餐的酸奶也是按实际吃的 180 g 记录的。"),
        ("coach", "收到了。我们下次一起看训练记录和饮食记录，再决定下一阶段怎么安排。"),
    ],
    "陈昊": [
        ("student", "刚把今天的全身训练记录好了，最后一组比前两组慢一些。"),
        ("coach", "我看到记录了。你说的是肩推还是划船？"),
        ("student", "肩推。前两组各 10 次，最后一组做了 8 次，后面就停了。"),
        (
            "coach",
            "明白，把最后一组按 8 次保留下来。下次训练前我们对照这次的实际表现看。",
        ),
        ("student", "午餐我忘了把西兰花记进去，刚补上了。"),
        ("coach", "补完以后再核对当天餐次是否齐全，没吃的餐次按实际情况记录。"),
        ("student", "好，我还没吃晚餐，晚些时候再确认当天记录。"),
        ("coach", "可以，吃完再记。今天先到这里。"),
        ("student", "收到，谢谢！"),
    ],
    "陶然": [
        ("student", "周末羽毛球活动改到周六上午了，训练安排需要一起调整吗？"),
        ("coach", "先告诉我周六预计打多久，以及周日有没有其他安排。"),
        ("student", "大概一个半小时，周日晚上可以正常训练。"),
        ("coach", "我会结合现有安排再给你调整。你先把可训练时间更新到档案里。"),
        ("student", "已更新。最近午餐经常在公司食堂，食物份量只能估一下。"),
        (
            "coach",
            "记录你实际选择的食物和能确认的份量，备注估计的部分。复盘时我们一起看记录习惯。",
        ),
        ("student", "好，今天我把主食和肉分开记了，回头看会更清楚。"),
    ],
    "白露": [
        ("student", "周日长距离骑行准备提早出发，早餐要提前准备。"),
        ("coach", "你预计几点出发？现在的早餐通常吃什么？"),
        ("student", "六点半。平时是燕麦粥和酸奶，但那天可能来不及现做。"),
        (
            "coach",
            "把你方便提前准备的选择列一下，我们再核对当天安排。先保留真实的饮食记录。",
        ),
        ("student", "可以提前装好酸奶和燕麦，另外带一份主食。"),
        ("coach", "好，骑行后的饮食也照常记录，方便我们看完整一天。"),
        ("student", "明白，我会在晚上把当天的记录确认好。"),
    ],
    "许安宁": [
        ("student", "下周要出差三天，酒店有没有器械现在还不确定。"),
        ("coach", "先把出差日期和可用时间发来，确认器械后我再核对训练内容。"),
        ("student", "周二到周四，每天晚上能留半小时。饮食大概都在外面解决。"),
        ("coach", "收到。你可以在档案中更新这段时间的训练条件和饮食条件。"),
        ("student", "已经写了。上周有两天早餐没记，我在记录里留空了。"),
        ("coach", "好，保留真实缺项。我们复盘时优先看看出差期间怎样把记录做得更方便。"),
        ("student", "行，我到酒店以后再告诉你器械情况。"),
    ],
    "韩晓东": [
        ("student", "今天网球练完以后补了实际训练记录，日期没有填错吧？"),
        ("coach", "你记录的是今天的自主训练吗？"),
        ("student", "对，计划里的力量训练是昨天完成的，今天这一条是另外的。"),
        ("coach", "这样分开是对的。计划训练和自主训练各保留各的实际记录。"),
        ("student", "那我今天的饮食也单独按今天的日期填。"),
        ("coach", "对。下一次复盘我们会一起看这几天的训练与营养。"),
    ],
    "唐可欣": [
        ("student", "周末晨跑提前了，想先和你确认当天的早餐安排。"),
        ("coach", "把当天出发时间和你方便准备的食物发来，我们核对现有计划。"),
        ("student", "七点出发，家里有燕麦、酸奶和米饭。"),
        ("coach", "收到，我会按你实际能准备的条件来调整，不用额外买很多东西。"),
        ("student", "昨天的晚餐我少吃了一份主食，记录里已经改成实际份量了。"),
        ("coach", "看到了。实际和计划分开保留，复盘时就能看出差异。"),
        ("student", "好，我今天会继续把餐次记完整。"),
    ],
    "余悦": [
        ("student", "我把午餐记了两次，应该删掉重复的那条吗？"),
        ("coach", "如果确实是同一餐重复记录，保留真实的一条即可。你先核对日期和餐次。"),
        ("student", "两条都是今天午餐，食物也一样。我已经把重复的那条处理了。"),
        ("coach", "好，再检查一下当天汇总是否对应你实际吃的内容。"),
        ("student", "现在对了，能量数值没有刚才那么高了。"),
        ("coach", "收到，晚上吃完再确认当天记录。"),
    ],
}


def populate(coach, student, conversation, turns, index):
    cid = conversation["id"]
    if cid in saved["conversations"]:
        return 0
    with Session(get_engine()) as db:
        previous = db.scalar(
            select(Message.created_at)
            .where(Message.conversation_id == UUID(cid))
            .order_by(Message.seq.desc())
            .limit(1)
        )
    now = datetime.now(UTC) - timedelta(minutes=index * 2)
    start = max(
        previous + timedelta(seconds=1) if previous else now - timedelta(hours=1),
        now - timedelta(hours=16 - index),
    )
    step = min(90, max(1, int((now - start).total_seconds() / max(1, len(turns)))))
    ids = []
    for turn, (role, body) in enumerate(turns):
        result = req(
            coach if role == "coach" else student,
            "POST",
            f"/conversations/{cid}/messages",
            json={
                "clientMessageId": str(
                    uuid5(NAMESPACE_URL, f"fitnourish-message-review-v1:{cid}:{turn}")
                ),
                "body": body,
            },
        )
        ids.append((result["id"], start + timedelta(seconds=step * turn)))
    with Session(get_engine()) as db:
        for mid, date in ids:
            db.execute(
                update(Message).where(Message.id == UUID(mid)).values(created_at=date)
            )
        db.commit()
    saved["conversations"][cid] = {
        "student": conversation["studentName"],
        "kind": conversation["kind"],
        "messages": len(ids),
    }
    JOURNAL.write_text(
        json.dumps(saved, ensure_ascii=False, indent=2), encoding="utf-8"
    )
    return len(ids)


try:
    coach = client(META["actors"]["coachA"]["id"])
    inbox = pages(coach, "/conversations")
    total, count = 0, 0
    for index, (name, turns) in enumerate(DIALOGUES.items()):
        private = next(
            (
                row
                for row in inbox
                if row["studentName"] == name
                and row["kind"] == "private"
                and row["writable"]
            ),
            None,
        )
        if not private:
            continue
        student = client(private["studentId"])
        total += populate(coach, student, private, turns, index)
        count += 1
        feedback = next(
            (
                row
                for row in inbox
                if row["studentId"] == private["studentId"]
                and row["kind"] == "feedback"
                and row["workoutLogId"]
                and row["writable"]
                and not row["recordRemoved"]
            ),
            None,
        )
        if feedback and index < 4:
            turns = [
                (
                    "student",
                    f"这条“{feedback['recordLabel']}”我已经按实际做完的情况记录了。",
                ),
                ("coach", "收到，我们对照这条记录看。哪一组和计划的差距最明显？"),
                ("student", "最后一组少了几次，我没有把次数补成计划值。"),
                ("coach", "这样记录就可以，保持真实。下一次会结合这次记录再看安排。"),
                ("student", "好，我在备注里也写了，之后就容易对照了。"),
            ]
            total += populate(coach, student, feedback, turns, index)
            count += 1
        if index < 3:
            meals = req(
                coach,
                "GET",
                f"/students/{private['studentId']}/meals",
                params={"relationshipId": private["relationshipId"]},
            )["items"]
            if meals:
                feedback = req(
                    coach,
                    "POST",
                    "/conversations",
                    json={
                        "relationshipId": private["relationshipId"],
                        "mealLogId": meals[0]["id"],
                    },
                )
                total += populate(
                    coach,
                    student,
                    feedback,
                    [
                        (
                            "student",
                            "这餐的实际份量已经改好了，和计划的份量不完全一样。",
                        ),
                        (
                            "coach",
                            "我看到了。食物名称和实际份量分开核对，就能看清这一餐的差异。",
                        ),
                        ("student", "酸奶我按包装上的份量记录了，主食也重新称了一次。"),
                        ("coach", "收到，晚餐照常记录，吃完后再确认当天的餐次。"),
                    ],
                    index,
                )
                count += 1
        print(f"Prepared conversation data for {name}", flush=True)
    print(f"Added {total} messages across {count} conversation scenarios.", flush=True)
finally:
    for session in clients:
        session.close()
    if sessions:
        with Session(get_engine()) as db:
            db.execute(
                update(LoginSession)
                .where(LoginSession.token_digest.in_(sessions))
                .values(revoked_at=datetime.now(UTC))
            )
            db.commit()
