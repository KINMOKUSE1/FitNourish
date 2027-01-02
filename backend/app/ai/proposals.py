from pydantic import TypeAdapter

from app.ai.schemas import AIProposal
from app.plans.validation import conflict

proposal_adapter = TypeAdapter(AIProposal)


def sample(payload):
    resource = payload["resources"][0]
    if payload["kind"] == "training":
        kind = resource["measureKind"]
        target = {"seconds": 60} if kind == "timed" else {"reps": 10}
        if kind == "weighted_reps":
            target["kg"] = 10
        content = {
            "sessions": [
                {
                    "day": payload["dates"]["start"],
                    "title": "演示样例训练",
                    "exercises": [
                        {"exerciseVersionId": resource["versionId"], "sets": [target]}
                    ],
                }
            ]
        }
    else:
        content = {
            "days": [
                {
                    "day": payload["dates"]["start"],
                    "targets": {
                        "energyKcal": 1800,
                        "proteinG": 100,
                        "fatG": 60,
                        "carbohydrateG": 215,
                    },
                    "meals": [
                        {
                            "name": "演示样例餐次",
                            "items": [
                                {"foodVersionId": resource["versionId"], "grams": 100}
                            ],
                        }
                    ],
                }
            ]
        }
    return proposal_adapter.validate_python(
        {
            "kind": payload["kind"],
            "startsOn": payload["dates"]["start"],
            "endsOn": payload["dates"]["end"],
            "content": content,
            "summary": (
                "演示样例：预制单次安排，仅用于走查审核界面，"
                "不理解自然语言，不代表真实模型生成。"
            ),
            "unresolvedIssues": [],
        }
    ).model_dump(mode="json")


def inspect(db, draft, proposal, request):
    result = proposal_adapter.validate_python(proposal)
    if result.kind != draft.kind:
        return [conflict("AI_KIND_MISMATCH", "生成内容类别与当前草稿不符。")]
    conflicts = []
    allowed = {str(identifier) for identifier in request.resourceVersionIds}
    entries = (
        [entry for session in result.content.sessions for entry in session.exercises]
        if result.kind == "training"
        else [
            item
            for day in result.content.days
            for meal in day.meals
            for item in meal.items
        ]
    )
    if not entries:
        return [
            conflict("AI_EMPTY_PLAN", "这次结果没有具体安排，请调整要求后重新生成。")
        ]
    key = "exerciseVersionId" if result.kind == "training" else "foodVersionId"
    if any(str(getattr(entry, key)) not in allowed for entry in entries):
        conflicts.append(
            conflict(
                "AI_REFERENCE_OUTSIDE_INPUT",
                "生成内容使用了本次未批准的资源，不能采纳。",
            )
        )
    return conflicts
