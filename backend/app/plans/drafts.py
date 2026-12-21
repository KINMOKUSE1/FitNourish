from datetime import UTC, datetime
from typing import Annotated, Literal
from uuid import UUID, uuid4

from fastapi import APIRouter, HTTPException, Query, Security
from sqlalchemy import select

from app.auth import DB, WRITE, error_responses, session_cookie
from app.pagination import Cursor, Limit, page
from app.plans.intent import Intent, OptionalKey
from app.plans.models import PlanDraft
from app.plans.schemas import (
    DraftCreate,
    DraftEdit,
    DraftPage,
    DraftView,
    NutritionCopy,
    NutritionDayDraft,
    TemplateCopy,
    WorkoutDraft,
)
from app.plans.service import access, require_editable, template_access, view
from app.student_access import coached_student

router = APIRouter(prefix="/api/v1", responses=error_responses(401, 403, 404, 409, 422))
Token = Annotated[str | None, Security(session_cookie)]


@router.post(
    "/drafts/{draftId}/nutrition-days/copy",
    response_model=DraftView,
    operation_id="copyNutritionDay",
    dependencies=WRITE,
)
def copy_nutrition_day(
    draftId: UUID,
    body: NutritionCopy,
    db: DB,
    token: Token = None,
    key: OptionalKey = None,
):
    row = access(db, token, draftId)
    intent = Intent.from_payload(
        row.author_id,
        "copyNutritionDay",
        key,
        {"draftId": str(draftId), **body.model_dump(mode="json", exclude_unset=True)},
    )
    if intent.recall(db) is not None:
        return view(row, db)
    require_editable(db, row)
    if row.revision != body.draftRevision:
        raise HTTPException(409, "REVISION_CONFLICT")
    if row.kind != "nutrition":
        raise HTTPException(422, "NOT_NUTRITION_DRAFT")
    if any(day["day"] == body.targetDay.isoformat() for day in row.content["days"]):
        raise HTTPException(409, "NUTRITION_DAY_EXISTS")
    if len(row.content["days"]) >= 91:
        raise HTTPException(422, "DRAFT_TOO_LARGE")
    source = next(
        (
            day
            for day in row.content["days"]
            if day["day"] == body.sourceDay.isoformat()
        ),
        None,
    )
    if source is None:
        raise HTTPException(404, "RESOURCE_NOT_FOUND")
    copied = NutritionDayDraft.model_validate(
        {
            **source,
            "id": uuid4(),
            "day": body.targetDay,
            "meals": [
                {
                    **meal,
                    "id": uuid4(),
                    "items": [{**item, "id": uuid4()} for item in meal["items"]],
                }
                for meal in source["meals"]
            ],
        }
    )
    row.content = {"days": [*row.content["days"], copied.model_dump(mode="json")]}
    row.revision += 1
    intent.record(db, row.id)
    db.commit()
    return view(row, db)


@router.post(
    "/students/{studentId}/drafts",
    response_model=DraftView,
    status_code=201,
    operation_id="createPlanDraft",
    dependencies=WRITE,
)
def create_draft(
    studentId: UUID,
    body: DraftCreate,
    db: DB,
    token: Token = None,
    key: OptionalKey = None,
):
    relationship = coached_student(db, token, studentId, body.relationshipId)
    intent = Intent.from_payload(
        relationship.coach_id,
        "createPlanDraft",
        key,
        {
            "studentId": str(studentId),
            **body.model_dump(mode="json", exclude_unset=True),
        },
    )
    previous = intent.recall(db)
    if previous is not None:
        existing = db.get(PlanDraft, previous)
        if existing is None or existing.discarded_at is not None:
            raise HTTPException(409, "RESOURCE_ARCHIVED")
        return view(existing, db)
    row = PlanDraft(
        student_id=studentId,
        relationship_id=relationship.id,
        author_id=relationship.coach_id,
        kind=body.kind,
        name=body.name,
        starts_on=body.startsOn,
        ends_on=body.endsOn,
        content=body.content.model_dump(mode="json"),
    )
    db.add(row)
    db.flush()
    intent.record(db, row.id)
    db.commit()
    return view(row, db)


@router.post(
    "/drafts/{draftId}/from-template",
    response_model=DraftView,
    operation_id="copyTemplateToDraft",
    dependencies=WRITE,
)
def apply_template(
    draftId: UUID,
    body: TemplateCopy,
    db: DB,
    token: Token = None,
    key: OptionalKey = None,
):
    row = access(db, token, draftId)
    intent = Intent.from_payload(
        row.author_id,
        "copyTemplateToDraft",
        key,
        {"draftId": str(draftId), **body.model_dump(mode="json", exclude_unset=True)},
    )
    if intent.recall(db) is not None:
        return view(row, db)
    require_editable(db, row)
    if row.revision != body.draftRevision:
        raise HTTPException(409, "REVISION_CONFLICT")
    if row.kind != "training":
        raise HTTPException(422, "NOT_TRAINING_DRAFT")
    source = template_access(db, token, body.templateId)
    if len(row.content["sessions"]) >= 120:
        raise HTTPException(422, "DRAFT_TOO_LARGE")
    workout = WorkoutDraft.model_validate(
        {
            "day": body.day,
            "title": source.name,
            "exercises": [
                {**exercise, "id": uuid4()} for exercise in source.content["exercises"]
            ],
        }
    )
    row.content = {
        "sessions": [*row.content["sessions"], workout.model_dump(mode="json")]
    }
    row.revision += 1
    intent.record(db, row.id)
    db.commit()
    return view(row, db)


@router.get(
    "/students/{studentId}/drafts",
    response_model=DraftPage,
    operation_id="listPlanDrafts",
)
def list_drafts(
    studentId: UUID,
    db: DB,
    token: Token = None,
    kind: Literal["training", "nutrition"] | None = None,
    relationshipId: UUID | None = None,
    limit: Limit = 20,
    cursor: Cursor = None,
):
    relation = coached_student(db, token, studentId, relationshipId)
    statement = select(PlanDraft).where(
        PlanDraft.relationship_id == relation.id, PlanDraft.discarded_at.is_(None)
    )
    if kind:
        statement = statement.where(PlanDraft.kind == kind)
    rows, cursor = page(db, statement, PlanDraft, limit, cursor)
    return {
        "relationshipId": relation.id,
        "items": [view(row, db) for row in rows],
        "nextCursor": cursor,
    }


@router.get("/drafts/{draftId}", response_model=DraftView, operation_id="getPlanDraft")
def get_draft(draftId: UUID, db: DB, token: Token = None):
    return view(access(db, token, draftId), db)


@router.put(
    "/drafts/{draftId}",
    response_model=DraftView,
    operation_id="editPlanDraft",
    dependencies=WRITE,
)
def edit_draft(draftId: UUID, body: DraftEdit, db: DB, token: Token = None):
    row = access(db, token, draftId)
    require_editable(db, row)
    if row.revision != body.revision:
        raise HTTPException(409, "REVISION_CONFLICT")
    if row.relationship_id != body.relationshipId:
        raise HTTPException(409, "RELATIONSHIP_CHANGED")
    if row.kind != body.kind:
        raise HTTPException(422, "IMMUTABLE_PLAN_KIND")
    row.name = body.name
    row.starts_on = body.startsOn
    row.ends_on = body.endsOn
    row.content = body.content.model_dump(mode="json")
    row.revision += 1
    db.commit()
    return view(row, db)


@router.delete(
    "/drafts/{draftId}",
    status_code=204,
    operation_id="discardPlanDraft",
    dependencies=WRITE,
)
def discard_draft(
    draftId: UUID, revision: Annotated[int, Query(ge=1)], db: DB, token: Token = None
):
    row = access(db, token, draftId)
    require_editable(db, row)
    if row.revision != revision:
        raise HTTPException(409, "REVISION_CONFLICT")
    row.discarded_at = datetime.now(UTC)
    db.commit()
