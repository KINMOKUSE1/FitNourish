"""Opt-in fictional teaching resources; reruns preserve all existing revisions."""

from uuid import NAMESPACE_URL, uuid5

from sqlalchemy.orm import Session

from app.auth import get_engine
from app.library.models import LibraryItem
from app.library.schemas import ExerciseFields, FoodFields
from app.library.service import new_version, normalized


def main():
    exercises = [
        ExerciseFields(
            name="[示例] 哑铃深蹲",
            bodyPart="腿部",
            equipment="哑铃",
            measureKind="weighted_reps",
            instructions="双脚稳定站立，屈髋屈膝下蹲后站起。",
            isDemo=True,
        ),
        ExerciseFields(
            name="[示例] 俯卧撑",
            bodyPart="胸部",
            equipment="徒手",
            measureKind="bodyweight_reps",
            instructions="身体保持稳定，屈肘下降后推起。",
            isDemo=True,
        ),
        ExerciseFields(
            name="[示例] 平板支撑",
            bodyPart="核心",
            equipment="瑜伽垫",
            measureKind="timed",
            instructions="前臂支撑，保持躯干稳定并自然呼吸。",
            isDemo=True,
        ),
    ]
    foods = [
        FoodFields(
            name=f"[示例] {name}",
            category=category,
            state=state,
            unit="per_100g",
            energyKcal=energy,
            proteinG=protein,
            fatG=fat,
            carbohydrateG=carb,
            source="虚构教学数据，仅用于功能演示",
            isDemo=True,
        )
        for name, category, state, energy, protein, fat, carb in [
            ("大米", "主食", "raw", 350, 7, 1, 78),
            ("大米", "主食", "cooked", 120, 3, 0.3, 26),
            ("鸡胸肉", "蛋白质", "cooked", 160, 30, 4, 0),
            ("豆腐", "蛋白质", "ready_to_eat", 80, 8, 4, 2),
            ("橄榄油", "脂肪", "ready_to_eat", 900, 0, 100, 0),
            ("西兰花", "蔬菜", "cooked", 35, 3, 0.4, 5),
            ("苹果", "水果", "raw", 52, 0.3, 0.2, 14),
        ]
    ]
    created = 0
    with Session(get_engine()) as db:
        for kind, body in [("exercise", item) for item in exercises] + [
            ("food", item) for item in foods
        ]:
            state = getattr(body, "state", "")
            identifier = uuid5(
                NAMESPACE_URL, f"fitnourish/demo/library/{kind}/{body.name}/{state}"
            )
            if db.get(LibraryItem, identifier) is not None:
                continue
            item = LibraryItem(
                id=identifier,
                kind=kind,
                name_key=normalized(body.name),
                state_key=state,
                revision=1,
                enabled=True,
            )
            db.add(item)
            db.flush()
            db.add(new_version(item, {**body.model_dump(mode="json"), "enabled": True}))
            created += 1
        db.commit()
    print(f"Created {created} fictional teaching resources; existing items unchanged")


if __name__ == "__main__":
    main()
