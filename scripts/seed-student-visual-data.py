# Standalone demo setup configures paths before application imports.
# ruff: noqa: E402
"""Fill the known local fictional cohort with two weeks of mobile preview data.
Use --main-only before --all. Back up first. No tests, model calls, real accounts,
or table resets. Existing records remain; obsolete starter placeholders are repaired.
"""

import argparse
import copy
import json
import os
import re
import sys
from collections import Counter
from datetime import UTC, date, datetime, time, timedelta
from decimal import Decimal
from pathlib import Path
from types import SimpleNamespace
from uuid import NAMESPACE_URL, UUID, uuid5
from zoneinfo import ZoneInfo

ROOT = Path(__file__).resolve().parents[1]
LOCAL = ROOT / ".local"
password = (LOCAL / "database.env").read_text("utf-8").strip().split("=", 1)[1]
os.environ["DATABASE_URL"] = (
    f"postgresql+psycopg://postgres:{password}@127.0.0.1:55478/postgres"
)
os.environ["PRIVATE_FILES_DIR"] = str(LOCAL / "private")
sys.path.insert(0, str(ROOT / "backend"))
from sqlalchemy import delete, func, select, update
from sqlalchemy.dialects.postgresql import Range
from sqlalchemy.orm import Session

from app.auth import get_engine
from app.library.models import ExerciseVersion, FoodVersion, LibraryItem
from app.meals.models import IntakeItem, MealLog, NutritionConfirmation
from app.meals.service import day_view
from app.messages.models import Conversation, FeedbackThread, Message
from app.models import Account, Base
from app.photos.models import Photo, PhotoGrant
from app.photos.storage import location
from app.plans import nutrition, training
from app.plans.delivery_models import (
    PlanVersion,
    PlanWindow,
    PrescribedSet,
    WorkoutSlot,
)
from app.plans.delivery_service import workout_views
from app.plans.models import PlanDraft
from app.plans.nutrition import day_views
from app.plans.nutrition_models import MealItem, MealSlot, NutritionDay
from app.plans.schemas import NutritionContent, TrainingContent
from app.profiles.models import Measurement, StudentProfile
from app.profiles.service import profile_view
from app.relations.models import CoachProfile, Relationship
from app.workouts.models import SetLog, WorkoutExercise, WorkoutLog

META = json.loads((LOCAL / "demo.json").read_text("utf-8"))
POPULATION = json.loads((LOCAL / "review-population.json").read_text("utf-8"))
CLOCK = json.loads((LOCAL / "demo-clock.json").read_text("utf-8"))
TODAY = date.fromisoformat(CLOCK["day"])
START = TODAY - timedelta(days=13)
END = TODAY + timedelta(days=7)
MAIN = UUID(META["studentId"])
STUDENTS = {UUID(key) for key in POPULATION["students"]} | {MAIN}
ACTORS = STUDENTS | {UUID(a["id"]) for a in META["actors"].values()}
JOURNAL = LOCAL / "student-visual-data.json"
REPORT = LOCAL / "student-visual-data-report.json"
state = json.loads(JOURNAL.read_text("utf-8")) if JOURNAL.exists() else {"students": {}}
OLD_EXERCISE = UUID("6a4f415f-96f3-4a56-989b-f4a9c5de88b3")
OLD_FOOD = UUID("b035035d-a6cd-46c5-a460-4382fff0b38e")
ZONE = ZoneInfo("Asia/Shanghai")
SEED = "fitnourish/student-mobile/2026-12-31/v1"


def ident(*parts):
    return uuid5(NAMESPACE_URL, SEED + "/" + "/".join(map(str, parts)))


def moment(day, hour=18, minute=30):
    return datetime.combine(day, time(hour, minute), ZONE).astimezone(UTC)


def persist():
    JOURNAL.write_text(
        json.dumps(state, ensure_ascii=False, indent=2) + "\n", encoding="utf-8"
    )


def resources(db, model):
    result = {}
    for row in db.scalars(
        select(model)
        .join(LibraryItem, model.item_id == LibraryItem.id)
        .where(LibraryItem.enabled.is_(True), model.enabled.is_(True))
        .order_by(model.number.desc())
    ):
        result.setdefault(row.name, row)
    return result


def validate_scope(db):
    for actor in ACTORS:
        row = db.get(Account, actor)
        if row is None or not row.email_key.endswith(("@example.com", "@example.test")):
            raise RuntimeError(
                "Only the known fictional account allowlist is eligible."
            )
    if TODAY != date(2026, 12, 31) or not {str(x) for x in ACTORS}.issubset(
        set(CLOCK["accountIds"])
    ):
        raise RuntimeError("Use the pinned local demo accounts only.")


def clean_placeholders(db, exercises, foods):
    replacement = exercises["哑铃卧推"]
    rice = foods["糙米饭"]
    old_ex = db.scalars(
        select(ExerciseVersion).where(ExerciseVersion.item_id == OLD_EXERCISE)
    ).all()
    old_food = db.scalars(
        select(FoodVersion).where(FoodVersion.item_id == OLD_FOOD)
    ).all()
    mapping = {
        str(OLD_EXERCISE): str(replacement.item_id),
        str(OLD_FOOD): str(rice.item_id),
        **{str(x.id): str(replacement.id) for x in old_ex},
        **{str(x.id): str(rice.id) for x in old_food},
    }
    names = {
        **{x.name: replacement.name for x in old_ex},
        **{x.name: rice.name for x in old_food},
        "虚构学员小明": "林予安",
    }

    def rewrite(value):
        if isinstance(value, dict):
            return {k: rewrite(v) for k, v in value.items()}
        if isinstance(value, list):
            return [rewrite(v) for v in value]
        if isinstance(value, str):
            if value in mapping:
                return mapping[value]
            for old, new in names.items():
                value = value.replace(old, new)
        return value

    ex_ids = [x.id for x in old_ex]
    food_ids = [x.id for x in old_food]
    own_slots = select(WorkoutSlot.id).where(WorkoutSlot.student_id.in_(STUDENTS))
    own_logs = select(WorkoutLog.id).where(WorkoutLog.student_id.in_(STUDENTS))
    own_meal_slots = (
        select(MealSlot.id)
        .join(NutritionDay)
        .where(NutritionDay.student_id.in_(STUDENTS))
    )
    own_meals = select(MealLog.id).where(MealLog.student_id.in_(STUDENTS))
    for model, column, allowed, ids, new in [
        (
            PrescribedSet,
            PrescribedSet.exercise_version_id,
            PrescribedSet.slot_id.in_(own_slots),
            ex_ids,
            replacement.id,
        ),
        (
            WorkoutExercise,
            WorkoutExercise.exercise_version_id,
            WorkoutExercise.workout_log_id.in_(own_logs),
            ex_ids,
            replacement.id,
        ),
        (
            MealItem,
            MealItem.food_version_id,
            MealItem.meal_slot_id.in_(own_meal_slots),
            food_ids,
            rice.id,
        ),
        (
            IntakeItem,
            IntakeItem.food_version_id,
            IntakeItem.meal_log_id.in_(own_meals),
            food_ids,
            rice.id,
        ),
    ]:
        db.execute(
            update(model).where(allowed, column.in_(ids)).values({column.key: new})
        )
        if db.scalar(select(func.count()).select_from(model).where(column.in_(ids))):
            raise RuntimeError(
                "Outside-demo placeholder references exist; deletion refused."
            )
    own_drafts = select(PlanDraft.id).where(PlanDraft.student_id.in_(STUDENTS))
    scopes = {
        "plan_drafts": lambda t: t.c.student_id.in_(STUDENTS),
        "plan_versions": lambda t: t.c.student_id.in_(STUDENTS),
        "workout_templates": lambda t: t.c.coach_id.in_(ACTORS),
        "ai_reviews": lambda t: t.c.draft_id.in_(own_drafts),
        "stage_reviews": lambda t: t.c.student_id.in_(STUDENTS),
        "delivery_previews": lambda t: t.c.draft_id.in_(own_drafts),
    }
    patched = 0
    for name, scope in scopes.items():
        table = Base.metadata.tables[name]
        columns = [c for c in table.columns if c.type.__class__.__name__ == "JSONB"]
        for row in db.execute(select(table).where(scope(table))).mappings():
            changes = {}
            for col in columns:
                value = rewrite(row[col.name])
                if value != row[col.name]:
                    changes[col.name] = value
            if changes:
                if name == "plan_drafts":
                    changes["revision"] = row["revision"] + 1
                db.execute(
                    update(table).where(table.c.id == row["id"]).values(**changes)
                )
                patched += 1
    for row in db.scalars(
        select(Conversation).where(
            Conversation.relationship_id.in_(
                select(Relationship.id).where(Relationship.student_id.in_(STUDENTS))
            )
        )
    ):
        row.student_name = rewrite(row.student_name)
    for row in db.scalars(
        select(StudentProfile).where(StudentProfile.student_id.in_(STUDENTS))
    ):
        if row.display_name == "虚构学员小明":
            row.display_name = "林予安"
            row.revision += 1
    db.flush()
    for model, ids in [(ExerciseVersion, ex_ids), (FoodVersion, food_ids)]:
        if ids:
            db.execute(delete(model).where(model.id.in_(ids)))
    db.execute(delete(LibraryItem).where(LibraryItem.id.in_([OLD_EXERCISE, OLD_FOOD])))
    db.flush()
    return (
        {
            "exerciseVersionsRemoved": len(ex_ids),
            "foodVersionsRemoved": len(food_ids),
            "jsonRecordsRepaired": patched,
        },
        replacement,
        rice,
    )


def complete_profile(db, sid, index):
    row = db.get(StudentProfile, sid)
    if not row:
        raise RuntimeError("Expected an existing fictional profile.")
    if not row.display_name:
        known = db.scalar(
            select(Conversation.student_name)
            .where(
                Conversation.relationship_id.in_(
                    select(Relationship.id).where(Relationship.student_id == sid)
                )
            )
            .limit(1)
        )
        row.display_name = known or f"学员{index + 1:02d}"
    if row.birth_date is None:
        row.birth_date = date(1997, 6, 12)
    if row.sex is None:
        row.sex = "undisclosed"
    if row.height_cm is None:
        row.height_cm = Decimal(170 + index % 10)
    defaults = {
        "experience": "beginner",
        "daysPerWeek": 3,
        "sessionMinutes": 45,
        "location": "健身房",
        "equipment": "哑铃、绳索器械",
        "activityLevel": "light",
        "availableDays": ["mon", "wed", "fri"],
    }
    row.training = {
        **defaults,
        **{k: v for k, v in row.training.items() if v not in (None, "", [])},
    }
    row.diet = {
        "dietType": "普通饮食",
        "mealsPerDay": 3,
        "allergies": "none",
        **{k: v for k, v in row.diet.items() if v not in (None, "")},
    }
    row.limitations = {"status": "none", **row.limitations}
    if sid == MAIN and row.training.get("location") == "家中":
        row.training = {
            **row.training,
            "location": "健身房",
            "equipment": "哑铃、绳索器械",
        }
    row.revision += 1
    return row


def training_entries(exercises, index=0):
    patterns = [
        ("哑铃高脚杯深蹲", "哑铃卧推", "坐姿划船"),
        ("罗马尼亚硬拉", "哑铃肩推", "坐姿划船"),
        ("哑铃高脚杯深蹲", "哑铃肩推", "哑铃卧推"),
    ]
    return [
        {
            "exerciseVersionId": str(exercises[name].id),
            "sets": [
                {
                    "kg": 12.0 if k != 2 else 20.0,
                    "reps": 10,
                    "restSeconds": 75 if k != 0 else 90,
                }
                for _ in range(3)
            ],
        }
        for k, name in enumerate(patterns[index % 3])
    ]


def meals_content(foods, day):
    menus = [
        ("早餐", [("燕麦粥", 350), ("原味酸奶", 250)]),
        ("午餐", [("鸡胸肉", 170), ("糙米饭", 300), ("西兰花", 180)]),
        ("晚餐", [("三文鱼", 160), ("糙米饭", 280), ("西兰花", 200)]),
    ]
    if day.day % 2:
        menus[2] = ("晚餐", [("鸡胸肉", 180), ("糙米饭", 300), ("原味酸奶", 200)])
    return [
        {
            "name": name,
            "items": [
                {"foodVersionId": str(foods[food].id), "grams": float(grams)}
                for food, grams in pairs
            ],
        }
        for name, pairs in menus
    ]


def expand_starter(db, sid, exercises, foods):
    if sid != MAIN:
        return
    for kind, key in [
        ("training", "trainingVersionId"),
        ("nutrition", "nutritionVersionId"),
    ]:
        version = db.get(PlanVersion, UUID(META[key]))
        if version.student_id != MAIN:
            raise RuntimeError("Unexpected starter owner.")
        others = db.scalars(
            select(PlanWindow).where(
                PlanWindow.student_id == MAIN,
                PlanWindow.kind == kind,
                PlanWindow.version_id != version.id,
            )
        ).all()
        if any(
            w.effective_days.lower <= END and w.effective_days.upper > START
            for w in others
        ):
            raise RuntimeError(
                "A manually delivered plan overlaps t"
                "he starter. No replacement performed"
                "."
            )
        version.original_start = START
        version.original_end = END
        version.name = (
            "全身力量 · 两周基础" if kind == "training" else "日常均衡 · 三餐安排"
        )
        db.get(PlanWindow, version.id).effective_days = Range(
            START, END + timedelta(days=1), bounds="[)"
        )
        if kind == "training":
            slots = db.scalars(
                select(WorkoutSlot)
                .where(WorkoutSlot.version_id == version.id)
                .order_by(WorkoutSlot.day)
            ).all()
            existing = {s.day for s in slots}
            for offset in range((END - START).days + 1):
                day = START + timedelta(days=offset)
                if day.weekday() in (0, 2, 4) and day not in existing:
                    content = TrainingContent.model_validate(
                        {
                            "sessions": [
                                {
                                    "day": str(day),
                                    "title": [
                                        "全身力量 · A",
                                        "上肢推拉 · B",
                                        "下肢基础 · C",
                                    ][offset % 3],
                                    "exercises": training_entries(exercises, offset),
                                }
                            ]
                        }
                    ).model_dump(mode="json")
                    training.materialize(db, version, SimpleNamespace(content=content))
            db.flush()
            for i, slot in enumerate(slots):
                if re.fullmatch(r"训练\d+", slot.title):
                    slot.title = ["全身力量 · A", "上肢推拉 · B", "下肢基础 · C"][i % 3]
                    log = db.scalar(
                        select(WorkoutLog).where(WorkoutLog.slot_id == slot.id)
                    )
                    if log:
                        log.title = slot.title
                if (
                    slot.day >= TODAY
                    and db.scalar(
                        select(WorkoutLog.id).where(WorkoutLog.slot_id == slot.id)
                    )
                    is None
                ):
                    old_orders = set(
                        db.scalars(
                            select(PrescribedSet.exercise_order).where(
                                PrescribedSet.slot_id == slot.id
                            )
                        )
                    )
                    for order, entry in enumerate(training_entries(exercises, i), 1):
                        if order in old_orders:
                            for number, target in enumerate(entry["sets"], 1):
                                prescribed = db.scalar(
                                    select(PrescribedSet).where(
                                        PrescribedSet.slot_id == slot.id,
                                        PrescribedSet.exercise_order == order,
                                        PrescribedSet.set_no == number,
                                    )
                                )
                                if prescribed:
                                    prescribed.exercise_version_id = UUID(
                                        entry["exerciseVersionId"]
                                    )
                                    prescribed.target_kg = Decimal(str(target["kg"]))
                                    prescribed.target_reps = target["reps"]
                                    prescribed.rest_seconds = target["restSeconds"]
                            continue
                        for number, target in enumerate(entry["sets"], 1):
                            db.add(
                                PrescribedSet(
                                    id=ident(slot.id, order, number),
                                    slot_id=slot.id,
                                    exercise_version_id=UUID(
                                        entry["exerciseVersionId"]
                                    ),
                                    exercise_order=order,
                                    set_no=number,
                                    target_kg=Decimal(str(target["kg"])),
                                    target_reps=target["reps"],
                                    target_seconds=None,
                                    rest_seconds=target["restSeconds"],
                                )
                            )
        else:
            days = db.scalars(
                select(NutritionDay).where(NutritionDay.version_id == version.id)
            ).all()
            existing = {d.day for d in days}
            for offset in range((END - START).days + 1):
                day = START + timedelta(days=offset)
                if day not in existing:
                    content = NutritionContent.model_validate(
                        {
                            "days": [
                                {
                                    "day": str(day),
                                    "targets": {
                                        "energyKcal": 2200.0,
                                        "proteinG": 140.0,
                                        "fatG": 70.0,
                                        "carbohydrateG": 250.0,
                                    },
                                    "meals": meals_content(foods, day),
                                }
                            ]
                        }
                    ).model_dump(mode="json")
                    nutrition.materialize(db, version, SimpleNamespace(content=content))
            db.flush()
            for planned in days:
                planned.energy_kcal = Decimal(2200)
                planned.protein_g = Decimal(140)
                planned.fat_g = Decimal(70)
                planned.carbohydrate_g = Decimal(250)
                slots = db.scalars(
                    select(MealSlot).where(MealSlot.nutrition_day_id == planned.id)
                ).all()
                for slot in slots:
                    if slot.name == "示例午餐":
                        slot.name = "午餐"
                        slot.ordinal = 99
                        for log in db.scalars(
                            select(MealLog).where(MealLog.meal_slot_id == slot.id)
                        ):
                            log.name = "午餐"
                db.flush()
                by_name = {s.name: s for s in slots}
                for order, meal in enumerate(meals_content(foods, planned.day), 1):
                    slot = by_name.get(meal["name"])
                    if slot is None:
                        slot = MealSlot(
                            id=ident(planned.id, meal["name"]),
                            nutrition_day_id=planned.id,
                            ordinal=order,
                            name=meal["name"],
                        )
                        db.add(slot)
                        db.flush()
                    else:
                        slot.ordinal = order
                    refs = {
                        r.food_version_id
                        for r in db.scalars(
                            select(MealItem).where(MealItem.meal_slot_id == slot.id)
                        )
                    }
                    next_order = (
                        db.scalar(
                            select(func.max(MealItem.ordinal)).where(
                                MealItem.meal_slot_id == slot.id
                            )
                        )
                        or 0
                    )
                    for item in meal["items"]:
                        if UUID(item["foodVersionId"]) not in refs:
                            next_order += 1
                            db.add(
                                MealItem(
                                    id=ident(slot.id, next_order),
                                    meal_slot_id=slot.id,
                                    ordinal=next_order,
                                    food_version_id=UUID(item["foodVersionId"]),
                                    grams=Decimal(str(item["grams"])),
                                )
                            )
        db.flush()
        if kind == "training":
            slots = db.scalars(
                select(WorkoutSlot)
                .where(WorkoutSlot.version_id == version.id)
                .order_by(WorkoutSlot.day, WorkoutSlot.ordinal)
            ).all()
            content = {
                "sessions": [
                    {
                        "id": str(w["id"]),
                        "day": str(w["day"]),
                        "title": w["title"],
                        "exercises": [
                            {
                                "id": str(ident(w["id"], e["exerciseOrder"])),
                                "exerciseVersionId": str(e["exerciseVersionId"]),
                                "sets": [
                                    {
                                        k: s[k]
                                        for k in (
                                            "kg",
                                            "reps",
                                            "seconds",
                                            "restSeconds",
                                        )
                                    }
                                    for s in e["sets"]
                                ],
                            }
                            for e in w["exercises"]
                        ],
                    }
                    for w in workout_views(db, slots)
                ]
            }
            content = TrainingContent.model_validate(content).model_dump(mode="json")
        else:
            days = db.scalars(
                select(NutritionDay)
                .where(NutritionDay.version_id == version.id)
                .order_by(NutritionDay.day)
            ).all()
            content = {
                "days": [
                    {
                        "id": str(d["id"]),
                        "day": str(d["day"]),
                        "targets": d["targets"],
                        "meals": [
                            {
                                "id": str(m["id"]),
                                "name": m["name"],
                                "items": [
                                    {
                                        "id": str(i["id"]),
                                        "foodVersionId": str(i["foodVersionId"]),
                                        "grams": i["grams"],
                                    }
                                    for i in m["items"]
                                ],
                            }
                            for m in d["meals"]
                        ],
                    }
                    for d in day_views(db, days)
                ]
            }
            content = NutritionContent.model_validate(content).model_dump(mode="json")
        version.content_snapshot = content
        version.profile_snapshot = profile_view(db, MAIN).model_dump(mode="json")
        draft = db.get(PlanDraft, version.draft_id)
        draft.name = version.name
        draft.starts_on = START
        draft.ends_on = END
        draft.content = copy.deepcopy(content)
        draft.revision += 1


def fill_records(db, sid, relation, index, exercises):
    stats = Counter()
    slots = db.scalars(
        select(WorkoutSlot)
        .where(WorkoutSlot.student_id == sid, WorkoutSlot.day.between(START, TODAY))
        .order_by(WorkoutSlot.day)
    ).all()
    for slot in slots:
        if db.scalar(select(WorkoutLog.id).where(WorkoutLog.slot_id == slot.id)):
            continue
        offset = (slot.day - START).days
        if slot.day != TODAY and (offset + index) % 8 == 5:
            continue
        targets = db.scalars(
            select(PrescribedSet)
            .where(PrescribedSet.slot_id == slot.id)
            .order_by(PrescribedSet.exercise_order, PrescribedSet.set_no)
        ).all()
        status = (
            "in_progress"
            if slot.day == TODAY
            else "skipped"
            if (offset + index) % 9 == 0
            else "partial"
            if (offset + index) % 4 == 1
            else "completed"
        )
        amount = (
            3
            if status == "in_progress"
            else 0
            if status == "skipped"
            else max(1, len(targets) - 2)
            if status == "partial"
            else len(targets)
        )
        log = WorkoutLog(
            id=ident(sid, slot.id, "actual"),
            student_id=sid,
            relationship_id=relation.id,
            slot_id=slot.id,
            performed_on=slot.day,
            title=slot.title,
            status=status,
            revision=amount + 2,
            notes="今天时间较短，先完成主要动作。"
            if status == "partial"
            else "动作比上次稳定，最后一组按实际次数记录。"
            if status == "completed"
            else "",
            started_at=moment(slot.day),
            ended_at=moment(slot.day, 19, 15) if status != "in_progress" else None,
            created_at=moment(slot.day),
        )
        db.add(log)
        db.flush()
        for order in sorted({s.exercise_order for s in targets}):
            group = [s for s in targets if s.exercise_order == order]
            db.add(
                WorkoutExercise(
                    workout_log_id=log.id,
                    ordinal=order,
                    exercise_version_id=group[0].exercise_version_id,
                    expected_sets=len(group),
                )
            )
        db.flush()
        for i, target in enumerate(targets[:amount]):
            db.add(
                SetLog(
                    workout_log_id=log.id,
                    exercise_order=target.exercise_order,
                    set_no=target.set_no,
                    kg=target.target_kg,
                    reps=8
                    if i == amount - 1 and status == "completed" and offset % 3 == 1
                    else target.target_reps,
                    seconds=target.target_seconds,
                )
            )
        stats["workoutsAdded"] += 1
    day = START + timedelta(days=1)
    if not db.scalar(
        select(WorkoutLog.id).where(
            WorkoutLog.student_id == sid, WorkoutLog.performed_on == day
        )
    ):
        exercise = exercises["哑铃肩推"]
        wid = ident(sid, "autonomous")
        db.add(
            WorkoutLog(
                id=wid,
                student_id=sid,
                relationship_id=relation.id,
                slot_id=None,
                performed_on=day,
                title="午休轻量练习",
                status="completed",
                revision=4,
                notes="自主练习，两组肩推。",
                started_at=moment(day, 12, 20),
                ended_at=moment(day, 12, 35),
                created_at=moment(day, 12, 20),
            )
        )
        db.flush()
        db.add(
            WorkoutExercise(
                workout_log_id=wid,
                ordinal=1,
                exercise_version_id=exercise.id,
                expected_sets=2,
            )
        )
        db.flush()
        for n in (1, 2):
            db.add(
                SetLog(
                    workout_log_id=wid,
                    exercise_order=1,
                    set_no=n,
                    kg=Decimal(8),
                    reps=12,
                    seconds=None,
                )
            )
        stats["autonomousAdded"] += 1
    db.flush()
    for planned in db.scalars(
        select(NutritionDay).where(
            NutritionDay.student_id == sid, NutritionDay.day.between(START, TODAY)
        )
    ):
        offset = (planned.day - START).days
        empty = planned.day != TODAY and (offset + index) % 13 == 6
        for slot in db.scalars(
            select(MealSlot)
            .where(MealSlot.nutrition_day_id == planned.id)
            .order_by(MealSlot.ordinal)
        ):
            if db.scalar(select(MealLog.id).where(MealLog.meal_slot_id == slot.id)):
                continue
            if empty or (
                slot.name == "晚餐"
                and (planned.day == TODAY or (offset + index) % 5 == 2)
            ):
                continue
            not_eaten = slot.name == "早餐" and (offset + index) % 11 == 4
            mid = ident(sid, slot.id, "actual")
            db.add(
                MealLog(
                    id=mid,
                    student_id=sid,
                    relationship_id=relation.id,
                    meal_slot_id=slot.id,
                    eaten_on=planned.day,
                    name=slot.name,
                    status="not_eaten" if not_eaten else "recorded",
                    revision=1,
                    created_at=moment(
                        planned.day,
                        8 if slot.name == "早餐" else 12 if slot.name == "午餐" else 19,
                        15,
                    ),
                )
            )
            db.flush()
            if not not_eaten:
                items = db.scalars(
                    select(MealItem)
                    .where(MealItem.meal_slot_id == slot.id)
                    .order_by(MealItem.ordinal)
                ).all()
                ratio = Decimal(["0.90", "1.00", "1.05"][(offset + index) % 3])
                for item in items:
                    db.add(
                        IntakeItem(
                            id=ident(mid, item.ordinal),
                            meal_log_id=mid,
                            ordinal=item.ordinal,
                            food_version_id=item.food_version_id,
                            grams=(item.grams * ratio).quantize(Decimal(".01")),
                        )
                    )
            stats["mealsAdded"] += 1
        db.flush()
        view = day_view(db, sid, planned.day)
        if view["canConfirm"] and planned.day < TODAY and (offset + index) % 4 != 3:
            confirmation = db.get(NutritionConfirmation, (sid, planned.day))
            if confirmation is None:
                db.add(
                    NutritionConfirmation(
                        student_id=sid,
                        day=planned.day,
                        basis=view["basis"],
                        confirmed_at=moment(planned.day, 21),
                    )
                )
            else:
                confirmation.basis = view["basis"]
            stats["confirmedDays"] += 1
    return stats


def fill_measurements(db, sid, index):
    latest = db.scalar(
        select(Measurement)
        .where(Measurement.student_id == sid, Measurement.metric == "weight_kg")
        .order_by(Measurement.measured_at.desc())
        .limit(1)
    )
    weight = float(latest.value) if latest else 68 + index % 15
    values = {
        "weight_kg": weight,
        "body_fat_percent": 20.5 + index % 6,
        "waist_cm": 77 + index % 9,
        "hip_cm": 94 + index % 8,
        "chest_cm": 92 + index % 10,
    }
    existing = {
        (m.metric, m.measured_at.astimezone(ZONE).date())
        for m in db.scalars(select(Measurement).where(Measurement.student_id == sid))
    }
    count = 0
    for offset in (0, 3, 6, 9, 13):
        day = START + timedelta(days=offset)
        for metric, base in values.items():
            if (metric, day) in existing:
                continue
            variation = (13 - offset) * (
                0.045
                if metric == "weight_kg"
                else 0.025
                if metric == "body_fat_percent"
                else 0.035
            )
            db.add(
                Measurement(
                    id=ident(sid, metric, day),
                    student_id=sid,
                    metric=metric,
                    value=Decimal(str(round(base + variation, 2))),
                    measured_at=moment(day, 7, 30),
                    revision=1,
                    created_at=moment(day, 7, 30),
                    updated_at=moment(day, 7, 30),
                )
            )
            count += 1
    return count


def fill_photos(db, sid, relation):
    existing = db.scalars(
        select(Photo)
        .where(Photo.student_id == sid, Photo.deleted_at.is_(None))
        .order_by(Photo.taken_on)
    ).all()
    count = 0
    for day in (START, TODAY):
        for angle in ("front", "side", "back"):
            if any(p.taken_on == day and p.angle == angle for p in existing):
                continue
            candidates = [
                p
                for p in existing
                if p.angle == angle
                and p.width >= 500
                and location(p.id, "original").exists()
            ]
            if not candidates:
                continue
            source = candidates[0] if day == START else candidates[-1]
            identifier = ident(sid, day, angle, "photo")
            # Reuse the existing fictional body illustration,
            # never a photo of another person.
            for variant in ("original", "thumbnail"):
                location(identifier, variant).write_bytes(
                    location(source.id, variant).read_bytes()
                )
            db.add(
                Photo(
                    id=identifier,
                    student_id=sid,
                    relationship_id=relation.id,
                    taken_on=day,
                    angle=angle,
                    width=source.width,
                    height=source.height,
                    created_at=moment(day, 7, 45),
                )
            )
            db.flush()
            if angle != "back":
                db.add(
                    PhotoGrant(
                        photo_id=identifier,
                        relationship_id=relation.id,
                        granted_at=moment(day, 7, 50),
                    )
                )
            count += 1
    return count


def append_messages(db, conversation, actors, texts, base, tag):
    for n, (who, body) in enumerate(texts):
        mid = ident(conversation.id, tag, n)
        if db.get(Message, mid):
            continue
        conversation.last_seq += 1
        db.add(
            Message(
                id=mid,
                conversation_id=conversation.id,
                sender_id=actors[who],
                client_message_id=ident(mid, "client"),
                seq=conversation.last_seq,
                body=body,
                created_at=base + timedelta(minutes=n * 3),
            )
        )


def fill_conversations(db, sid, relation, profile, index):
    private = db.scalar(
        select(Conversation).where(
            Conversation.relationship_id == relation.id,
            Conversation.feedback_thread_id.is_(None),
        )
    )
    if private is None:
        coach = db.get(CoachProfile, relation.coach_id)
        private = Conversation(
            id=ident(sid, "private"),
            relationship_id=relation.id,
            feedback_thread_id=None,
            student_name=profile.display_name,
            coach_name=coach.display_name if coach else "教练",
            last_seq=0,
            created_at=moment(START, 9),
        )
        db.add(private)
        db.flush()
    actors = {"student": sid, "coach": relation.coach_id}
    last = db.scalar(
        select(func.max(Message.created_at)).where(
            Message.conversation_id == private.id
        )
    )
    # Keep old messages and their chronological sequence. New private
    # followups use real time.
    base = (
        max(datetime.now(UTC) - timedelta(minutes=15), last + timedelta(minutes=1))
        if last
        else moment(TODAY, 14)
    )
    append_messages(
        db, private, actors, private_dialogue(index), base, "mobile-followup"
    )
    db.flush()
    logs = db.scalars(
        select(WorkoutLog)
        .where(
            WorkoutLog.student_id == sid,
            WorkoutLog.slot_id.is_not(None),
            WorkoutLog.removed_at.is_(None),
            WorkoutLog.performed_on.between(START, TODAY),
        )
        .order_by(WorkoutLog.performed_on)
    ).all()
    for log in logs[:: max(1, len(logs) // 3)][:3]:
        if db.scalar(
            select(FeedbackThread.id).where(FeedbackThread.workout_log_id == log.id)
        ):
            continue
        thread = FeedbackThread(
            id=ident(log.id, "feedback"),
            relationship_id=relation.id,
            workout_log_id=log.id,
            meal_log_id=None,
        )
        db.add(thread)
        db.flush()
        conversation = Conversation(
            id=ident(thread.id, "conversation"),
            relationship_id=relation.id,
            feedback_thread_id=thread.id,
            student_name=profile.display_name,
            coach_name=private.coach_name,
            last_seq=0,
            created_at=moment(log.performed_on, 19, 30),
        )
        db.add(conversation)
        db.flush()
        append_messages(
            db,
            conversation,
            actors,
            [
                ("student", "这次最后一组比较吃力，我已经按实际完成量保存了。"),
                (
                    "coach",
                    "看到了，记录里保留实际值就可以。下次开始前可以先看看这个动作的上次成绩。",
                ),
                ("student", "好的，休息计时也用上了，比之前容易控制节奏。"),
                ("coach", "收到，继续记录每次完成的情况。"),
            ],
            moment(log.performed_on, 19, 35),
            "workout-feedback",
        )
    meals = db.scalars(
        select(MealLog)
        .where(
            MealLog.student_id == sid,
            MealLog.status == "recorded",
            MealLog.removed_at.is_(None),
            MealLog.eaten_on.between(START, TODAY),
        )
        .order_by(MealLog.eaten_on)
    ).all()
    for meal in meals[:: max(1, len(meals) // 3)][:3]:
        if db.scalar(
            select(FeedbackThread.id).where(FeedbackThread.meal_log_id == meal.id)
        ):
            continue
        thread = FeedbackThread(
            id=ident(meal.id, "feedback"),
            relationship_id=relation.id,
            workout_log_id=None,
            meal_log_id=meal.id,
        )
        db.add(thread)
        db.flush()
        conversation = Conversation(
            id=ident(thread.id, "conversation"),
            relationship_id=relation.id,
            feedback_thread_id=thread.id,
            student_name=profile.display_name,
            coach_name=private.coach_name,
            last_seq=0,
            created_at=moment(meal.eaten_on, 20),
        )
        db.add(conversation)
        db.flush()
        append_messages(
            db,
            conversation,
            actors,
            [
                ("student", "这餐主食和计划有一点差别，我按实际份量记了。"),
                ("coach", "看到了。食物和克数都在这条记录里，之后回看就能对照。"),
                ("student", "酸奶也按包装上的份量填好了。"),
                ("coach", "收到，其他餐照常记录就行。"),
            ],
            moment(meal.eaten_on, 20, 5),
            "meal-feedback",
        )


def private_dialogue(index):
    themes = [
        (
            "这两周记录下来，训练时间比之前规律了。",
            "可以从进度页对照最近两周的记录，再看单个动作。",
            "今天午餐已经记好了，晚餐吃完再补。",
            "收到，晚餐后再核对当天的餐次。",
        ),
        (
            "出差时器材可能不一样，想先看看动作需要什么。",
            "可以先打开训练预览和动作库，安排需要调整时在这里告诉我。",
            "好，我先核对酒店有哪些器材。",
            "等你确认器材后，我们再一起看后续安排。",
        ),
        (
            "计划一组10次，如果最后只做了8次，就填8次吗？",
            "对，按实际完成量记录，计划目标会单独保留。",
            "明白了，其他已经保存的组我就不重新填了。",
            "这样就对了，下次可以直接对照上次成绩。",
        ),
        (
            "中午忘记记录了，现在补上还来得及吧？",
            "可以，打开对应日期和餐次，把实际吃的食物与份量补上。",
            "已经找到午餐了，克数也填好了。",
            "收到，这样当天汇总就能反映实际摄入。",
        ),
        (
            "想看看这两周有没有变化，先看哪里比较直观？",
            "先看进度里的综合记录，再点开体测或具体动作。",
            "好，我也想把这次体测和上次对照一下。",
            "新数据已经记下的话，就可以按时间一起看。",
        ),
        (
            "有一天没有训练，不用把其他天的记录也改掉吧？",
            "不用，每次训练独立记录，没练的那次保留原来的状态。",
            "好，我只核对对应的那一天。",
            "收到，其他已经完成的记录照常保留。",
        ),
        (
            "餐单里的份量和我实际吃的不一样，记录哪一个？",
            "记录实际吃的食物和克数，推荐餐单会作为参照单独显示。",
            "明白，我已经按实际份量改好了。",
            "可以，之后看实际摄入和推荐量就容易对照了。",
        ),
        (
            "训练中途要离开一下，回来前面的记录还在吗？",
            "已保存的组会保留，回来打开继续训练就能接着记录。",
            "那我先把做完的组保存，再去忙。",
            "好的，未保存的修改处理完再离开就行。",
        ),
    ]
    a, b, c, d = themes[index % len(themes)]
    return [
        ("student", a),
        ("coach", b),
        ("student", "好的，我先照页面上的记录核对。"),
        ("coach", "有具体一餐或一次训练的问题，也可以从那条记录打开评论。"),
        ("student", c),
        ("coach", d),
    ]


def finish_fixture_details(db):
    # Correct only this command's deterministic fixture messages, never user messages.
    for thread in db.scalars(
        select(FeedbackThread).where(
            FeedbackThread.relationship_id.in_(
                select(Relationship.id).where(Relationship.student_id.in_(STUDENTS))
            )
        )
    ):
        source_id = thread.workout_log_id or thread.meal_log_id
        if thread.id != ident(source_id, "feedback"):
            continue
        conversation = db.scalar(
            select(Conversation).where(Conversation.feedback_thread_id == thread.id)
        )
        if not conversation:
            continue
        tag = "workout-feedback" if thread.workout_log_id else "meal-feedback"
        bodies = None
        if thread.workout_log_id:
            log = db.get(WorkoutLog, thread.workout_log_id)
            if log.status == "skipped":
                bodies = [
                    "今天临时有事，这次没练，已经标记为跳过。",
                    "看到了，这次先保留跳过记录，后续安排在日历里查看。",
                    "好的，后面完成的训练我会继续记录。",
                    "收到，有时间变化可以在私聊里告诉我。",
                ]
            elif log.status == "in_progress":
                bodies = [
                    "已经做完的组先保存了，剩下的准备稍后继续。",
                    "看到了，回来时点继续训练，可以接着已有记录填写。",
                    "好的，这样不用重新填前面的组。",
                    "对，结束后再保存这次训练的完成状态。",
                ]
        else:
            item = db.scalar(
                select(IntakeItem)
                .where(IntakeItem.meal_log_id == thread.meal_log_id)
                .order_by(IntakeItem.ordinal)
            )
            food = db.get(FoodVersion, item.food_version_id) if item else None
            bodies = [
                "这餐的份量和计划有一点差别，我按实际吃的记录了。",
                "看到了，食物和克数都在这条记录里，之后回看就能对照。",
                f"{food.name}记的是 {float(item.grams):g} g，已经保存了。"
                if food
                else "这餐的实际份量已经保存了。",
                "收到，其他餐照常记录就行。",
            ]
        if bodies:
            for n, body in enumerate(bodies):
                message = db.get(Message, ident(conversation.id, tag, n))
                if message:
                    message.body = body
    # Keep the recent contact list varied, only rewriting this seed's own messages.
    for index, sid in enumerate([MAIN, *sorted(STUDENTS - {MAIN}, key=str)]):
        conversation = db.scalar(
            select(Conversation).where(
                Conversation.relationship_id.in_(
                    select(Relationship.id).where(Relationship.student_id == sid)
                ),
                Conversation.feedback_thread_id.is_(None),
            )
        )
        if conversation is None:
            continue
        own_ids = [ident(conversation.id, "mobile-followup", n) for n in range(6)]
        prior = db.scalar(
            select(func.max(Message.created_at)).where(
                Message.conversation_id == conversation.id, Message.id.not_in(own_ids)
            )
        )
        base = (
            max(datetime.now(UTC) - timedelta(minutes=15), prior + timedelta(minutes=1))
            if prior
            else moment(TODAY, 14)
        )
        for n, (_, body) in enumerate(private_dialogue(index)):
            message = db.get(Message, own_ids[n])
            if message:
                message.body = body
                message.created_at = base + timedelta(minutes=n * 3)
    # The starter contained a plain-color photo tile. Reuse the existing illustration.
    photo = db.get(Photo, UUID(META["photoId"]))
    if photo and photo.student_id == MAIN and photo.width < 500:
        source = db.scalar(
            select(Photo)
            .where(
                Photo.student_id == MAIN,
                Photo.angle == photo.angle,
                Photo.width >= 500,
                Photo.deleted_at.is_(None),
            )
            .order_by(Photo.taken_on.desc())
        )
        if source:
            backup = LOCAL / "backups" / "starter-photo-before-completion"
            backup.mkdir(parents=True, exist_ok=True)
            for variant in ("original", "thumbnail"):
                target = location(photo.id, variant)
                saved = backup / target.name
                if target.exists() and not saved.exists():
                    saved.write_bytes(target.read_bytes())
                target.write_bytes(location(source.id, variant).read_bytes())
            photo.width = source.width
            photo.height = source.height


def audit(db):
    rows = []
    for sid in sorted(STUDENTS, key=str):
        profile = db.get(StudentProfile, sid)
        planned = db.scalars(
            select(NutritionDay.day)
            .join(PlanWindow, NutritionDay.version_id == PlanWindow.version_id)
            .where(
                NutritionDay.student_id == sid,
                NutritionDay.day.between(START, END),
                PlanWindow.effective_days.contains(NutritionDay.day),
            )
        ).all()
        workouts = db.scalars(
            select(WorkoutLog).where(
                WorkoutLog.student_id == sid,
                WorkoutLog.removed_at.is_(None),
                WorkoutLog.performed_on.between(START, TODAY),
            )
        ).all()
        meals = db.scalars(
            select(MealLog).where(
                MealLog.student_id == sid,
                MealLog.removed_at.is_(None),
                MealLog.eaten_on.between(START, TODAY),
            )
        ).all()
        rows.append(
            {
                "studentId": str(sid),
                "name": profile.display_name,
                "nutritionPlanDays": len(set(planned)),
                "pastMealDays": len({m.eaten_on for m in meals}),
                "workouts": len(workouts),
                "workoutStates": dict(Counter(w.status for w in workouts)),
                "meals": len(meals),
                "measurements": db.scalar(
                    select(func.count())
                    .select_from(Measurement)
                    .where(
                        Measurement.student_id == sid,
                        Measurement.measured_at >= moment(START, 0, 0),
                    )
                ),
                "photos": db.scalar(
                    select(func.count())
                    .select_from(Photo)
                    .where(Photo.student_id == sid, Photo.deleted_at.is_(None))
                ),
                "conversations": db.scalar(
                    select(func.count())
                    .select_from(Conversation)
                    .where(
                        Conversation.relationship_id.in_(
                            select(Relationship.id).where(
                                Relationship.student_id == sid
                            )
                        )
                    )
                ),
            }
        )
    return {
        "businessDate": str(TODAY),
        "historyFrom": str(START),
        "plannedThrough": str(END),
        "students": rows,
        "placeholderLibraryItems": db.scalar(
            select(func.count())
            .select_from(LibraryItem)
            .where(LibraryItem.id.in_([OLD_EXERCISE, OLD_FOOD]))
        ),
    }


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    group = parser.add_mutually_exclusive_group(required=True)
    group.add_argument("--main-only", action="store_true")
    group.add_argument("--all", action="store_true")
    group.add_argument("--report", action="store_true")
    args = parser.parse_args()
    with Session(get_engine()) as db:
        validate_scope(db)
        if args.report:
            report = audit(db)
            REPORT.write_text(
                json.dumps(report, ensure_ascii=False, indent=2), encoding="utf-8"
            )
            print(json.dumps(report, ensure_ascii=False))
            return
        exercises, foods = resources(db, ExerciseVersion), resources(db, FoodVersion)
        cleanup, replacement, rice = clean_placeholders(db, exercises, foods)
        db.commit()
        print(json.dumps({"cleanup": cleanup}, ensure_ascii=False), flush=True)
        META["exercise"] = {
            "id": str(replacement.item_id),
            "versionId": str(replacement.id),
            "name": replacement.name,
            "measureKind": replacement.measure_kind,
        }
        META["food"] = {
            "id": str(rice.item_id),
            "versionId": str(rice.id),
            "name": rice.name,
        }
        (LOCAL / "demo.json").write_text(
            json.dumps(META, ensure_ascii=False, indent=2) + "\n", encoding="utf-8"
        )
    selected = [MAIN] if args.main_only else [MAIN, *sorted(STUDENTS - {MAIN}, key=str)]
    for index, sid in enumerate(selected):
        if state["students"].get(str(sid), {}).get("complete"):
            continue
        with Session(get_engine()) as db:
            relation = db.scalar(
                select(Relationship).where(
                    Relationship.student_id == sid, Relationship.ended_at.is_(None)
                )
            )
            if relation is None or relation.coach_id not in ACTORS:
                raise RuntimeError(
                    "Expected the fictional current coaching relationship."
                )
            profile = complete_profile(db, sid, index)
            exercises, foods = (
                resources(db, ExerciseVersion),
                resources(db, FoodVersion),
            )
            expand_starter(db, sid, exercises, foods)
            db.flush()
            added = fill_records(db, sid, relation, index, exercises)
            added["measurementsAdded"] = fill_measurements(db, sid, index)
            added["photosAdded"] = fill_photos(db, sid, relation)
            fill_conversations(db, sid, relation, profile, index)
            db.commit()
            state["students"][str(sid)] = {
                "complete": True,
                "name": profile.display_name,
                "added": dict(added),
            }
            persist()
            print(
                json.dumps(
                    {
                        "completed": len(state["students"]),
                        "of": len(STUDENTS),
                        "name": profile.display_name,
                        "added": dict(added),
                    },
                    ensure_ascii=False,
                ),
                flush=True,
            )
    with Session(get_engine()) as db:
        finish_fixture_details(db)
        db.commit()
        report = audit(db)
    REPORT.write_text(
        json.dumps(report, ensure_ascii=False, indent=2), encoding="utf-8"
    )
    print(
        json.dumps(
            {
                "done": len(state["students"]),
                "total": len(STUDENTS),
                "history": [str(START), str(TODAY)],
                "futureThrough": str(END),
            },
            ensure_ascii=False,
        ),
        flush=True,
    )


if __name__ == "__main__":
    main()
