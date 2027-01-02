"""Required-field accounting; completeness does not replace plan review."""

REQUIRED = (
    ("basic.displayName", "昵称"),
    ("basic.birthDate", "出生日期"),
    ("basic.sex", "性别"),
    ("basic.heightCm", "身高"),
    ("basic.weightKg", "当前体重"),
    ("goal.primaryGoal", "主要目标"),
    ("training.experience", "训练经验"),
    ("training.daysPerWeek", "每周可练天数"),
    ("training.sessionMinutes", "单次时长"),
    ("training.location", "训练场所"),
    ("training.activityLevel", "日常活动水平"),
    ("diet.dietType", "饮食类型"),
    ("diet.mealsPerDay", "每日餐次"),
    ("diet.allergies", "过敏情况"),
    ("health.status", "伤病或运动限制"),
)


def preparation(data):
    required = list(REQUIRED)
    if data["health"].get("status") == "known":
        required.append(("health.details", "伤病或运动限制描述"))
    if data["diet"].get("allergies") == "known":
        required.append(("diet.allergyDetails", "过敏情况描述"))
    missing = []
    for path, label in required:
        group, field = path.split(".")
        if data[group].get(field) is None:
            missing.append({"path": path, "label": label, "step": group})

    def count(fields, absent):
        total = len(fields)
        completed = total - len(absent)
        return {
            "completed": completed,
            "required": total,
            "percent": round(completed / total * 100, 1),
        }

    completion = count(required, missing)
    completion["byStep"] = {
        step: count(
            [f for f in required if f[0].startswith(step + ".")],
            [f for f in missing if f["step"] == step],
        )
        for step in ("basic", "goal", "training", "diet", "health")
    }
    training_missing = [f for f in missing if f["step"] != "diet"]
    nutrition_missing = [
        f
        for f in missing
        if f["step"] != "training" or f["path"] == "training.activityLevel"
    ]
    warnings = []
    if data["health"].get("status") == "unknown":
        warnings.append("伤病或运动限制尚未知，制定计划前需进一步确认。")
    if data["diet"].get("allergies") == "unknown":
        warnings.append("过敏情况尚未知，制定营养计划前需进一步确认。")
    return {
        "completion": completion,
        "readiness": {
            "training": {
                "ready": not training_missing,
                "missingFields": training_missing,
            },
            "nutrition": {
                "ready": not nutrition_missing,
                "missingFields": nutrition_missing,
            },
        },
        "warnings": warnings,
    }
