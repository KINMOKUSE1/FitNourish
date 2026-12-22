import re

from fastapi import HTTPException
from fastapi.encoders import jsonable_encoder
from sqlalchemy import select

from app.business_time import today
from app.library.models import ExerciseVersion, FoodVersion, LibraryItem
from app.library.service import CONTENT_FIELDS, normalized
from app.plans.validation import conflict
from app.profiles.service import profile_view


def scrub(value, name):
    if isinstance(value, dict):
        return {key: scrub(item, name) for key, item in value.items() if key != "id"}
    if isinstance(value, list):
        return [scrub(item, name) for item in value]
    if isinstance(value, str):
        if name:
            value = value.replace(name, "学员")
        value = re.sub(r"[\w.+-]+@[\w.-]+\.[A-Za-z]{2,}", "[联系方式已移除]", value)
        return re.sub(
            r"(?<!\d)(?:\+?86[- ]?)?1[3-9]\d{9}(?!\d)", "[联系方式已移除]", value
        )
    return value


def build_input(db, draft, body):
    if draft.revision != body.draftRevision:
        raise HTTPException(409, "REVISION_CONFLICT")
    profile = profile_view(db, draft.student_id)
    readiness = profile.readiness[draft.kind]
    conflicts = []
    if not readiness.ready:
        conflicts.append(
            conflict(
                "PROFILE_INCOMPLETE",
                "请先补齐对应计划所需的资料。",
                {field.path: [field.label] for field in readiness.missingFields},
            )
        )
    if profile.health.status == "unknown":
        conflicts.append(
            conflict("PROFILE_UNCONFIRMED", "伤病和运动限制仍未知，请与学员核实。")
        )
    if draft.kind == "nutrition" and profile.diet.allergies == "unknown":
        conflicts.append(
            conflict("PROFILE_UNCONFIRMED", "过敏信息尚未核实，不能生成或采用。")
        )
    known_risk = profile.health.status == "known" or (
        draft.kind == "nutrition" and profile.diet.allergies == "known"
    )
    if known_risk and not body.riskReview:
        conflicts.append(
            conflict("RISK_REVIEW_REQUIRED", "请说明如何核对已知限制及所选资源。")
        )
    current = today()
    if (
        draft.starts_on is None
        or draft.ends_on is None
        or draft.starts_on < current
        or draft.ends_on < draft.starts_on
        or (draft.ends_on - draft.starts_on).days > 90
    ):
        conflicts.append(
            conflict("INVALID_PLAN_DATES", "先保存今天起最多91天的有效计划日期。")
        )
    kind = "exercise" if draft.kind == "training" else "food"
    model = ExerciseVersion if kind == "exercise" else FoodVersion
    versions = list(
        db.scalars(
            select(model)
            .join(LibraryItem, model.item_id == LibraryItem.id)
            .where(
                model.id.in_(body.resourceVersionIds),
                LibraryItem.enabled.is_(True),
                model.number == LibraryItem.revision,
            )
            .order_by(model.id)
        )
    )
    if not versions or len(versions) != len(set(body.resourceVersionIds)):
        conflicts.append(
            conflict("AI_RESOURCES_REQUIRED", "请选择有效且启用的当前资源版本。")
        )
    if draft.kind == "training" and profile.training.equipment:
        available = normalized(profile.training.equipment)
        free = {"无", "无器械", "自重", "徒手", "none", "bodyweight"}
        for version in versions:
            required = normalized(version.equipment)
            if required not in free and required not in available:
                conflicts.append(
                    conflict(
                        "AI_EQUIPMENT_UNCONFIRMED",
                        f"所选动作需要「{version.equipment}」，与学员已填器械无法匹配，请核实或改选。",
                    )
                )
    if draft.kind == "nutrition" and profile.diet.allergies == "known":
        allergens = {
            normalized(term).removesuffix("过敏")
            for term in re.split(
                r"[，,、；;。\s（）()]+", profile.diet.allergyDetails or ""
            )
            if term
        }
        if any(
            term and term in normalized(version.name)
            for version in versions
            for term in allergens
        ):
            conflicts.append(
                conflict(
                    "AI_ALLERGEN_CONFLICT", "所选食物名称包含已声明的过敏项，必须改选。"
                )
            )
    if conflicts:
        return None, conflicts
    birth = profile.basic.birthDate
    age = (
        current.year
        - birth.year
        - ((current.month, current.day) < (birth.month, birth.day))
        if birth
        else None
    )
    basic = {
        "age": age,
        "goal": profile.goal.model_dump(mode="json"),
        "health": profile.health.model_dump(mode="json"),
    }
    if draft.kind == "training":
        basic["training"] = profile.training.model_dump(
            mode="json", exclude={"activityLevel"}
        )
    else:
        basic.update(
            {
                "sex": profile.basic.sex,
                "heightCm": profile.basic.heightCm,
                "weightKg": profile.basic.weightKg,
                "activityLevel": profile.training.activityLevel,
                "diet": profile.diet.model_dump(mode="json"),
            }
        )
    resources = [
        {
            "versionId": str(version.id),
            **{
                key: getattr(version, column)
                for key, column in CONTENT_FIELDS[kind].items()
                if key not in ("enabled", "isDemo")
            },
        }
        for version in versions
    ]
    payload = {
        "kind": draft.kind,
        "dates": {"start": draft.starts_on, "end": draft.ends_on},
        "profile": basic,
        "resources": resources,
        "draft": draft.content,
        "instruction": body.instruction,
        "riskReview": body.riskReview,
    }
    return scrub(jsonable_encoder(payload), profile.basic.displayName), []
