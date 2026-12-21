from datetime import UTC, datetime
from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, HTTPException, Query, Security
from sqlalchemy import select

from app.auth import DB, WRITE, error_responses, session_cookie
from app.pagination import Cursor, Limit, page
from app.plans.intent import Intent, OptionalKey
from app.plans.models import WorkoutTemplate
from app.plans.schemas import TemplateCreate, TemplateEdit, TemplatePage, TemplateView
from app.plans.service import template_access, template_view
from app.student_access import require_role

router = APIRouter(prefix="/api/v1", responses=error_responses(401, 403, 404, 409, 422))
Token = Annotated[str | None, Security(session_cookie)]


@router.post(
    "/workout-templates",
    response_model=TemplateView,
    status_code=201,
    operation_id="createWorkoutTemplate",
    dependencies=WRITE,
)
def create_template(
    body: TemplateCreate, db: DB, token: Token = None, key: OptionalKey = None
):
    coach = require_role(db, token, "coach")
    intent = Intent.from_payload(
        coach.id,
        "createWorkoutTemplate",
        key,
        body.model_dump(mode="json", exclude_unset=True),
    )
    previous = intent.recall(db)
    if previous is not None:
        existing = db.get(WorkoutTemplate, previous)
        if existing is None or existing.discarded_at is not None:
            raise HTTPException(409, "RESOURCE_ARCHIVED")
        return template_view(existing, db)
    row = WorkoutTemplate(
        coach_id=coach.id, name=body.name, content=body.content.model_dump(mode="json")
    )
    db.add(row)
    db.flush()
    intent.record(db, row.id)
    db.commit()
    return template_view(row, db)


@router.get(
    "/workout-templates",
    response_model=TemplatePage,
    operation_id="listWorkoutTemplates",
)
def list_templates(
    db: DB, token: Token = None, limit: Limit = 20, cursor: Cursor = None
):
    coach = require_role(db, token, "coach")
    rows, cursor = page(
        db,
        select(WorkoutTemplate).where(
            WorkoutTemplate.coach_id == coach.id, WorkoutTemplate.discarded_at.is_(None)
        ),
        WorkoutTemplate,
        limit,
        cursor,
    )
    return {"items": [template_view(row, db) for row in rows], "nextCursor": cursor}


@router.get(
    "/workout-templates/{templateId}",
    response_model=TemplateView,
    operation_id="getWorkoutTemplate",
)
def get_template(templateId: UUID, db: DB, token: Token = None):
    return template_view(template_access(db, token, templateId), db)


@router.put(
    "/workout-templates/{templateId}",
    response_model=TemplateView,
    operation_id="editWorkoutTemplate",
    dependencies=WRITE,
)
def edit_template(templateId: UUID, body: TemplateEdit, db: DB, token: Token = None):
    row = template_access(db, token, templateId)
    if row.revision != body.revision:
        raise HTTPException(409, "REVISION_CONFLICT")
    row.name = body.name
    row.content = body.content.model_dump(mode="json")
    row.revision += 1
    db.commit()
    return template_view(row, db)


@router.delete(
    "/workout-templates/{templateId}",
    status_code=204,
    operation_id="discardWorkoutTemplate",
    dependencies=WRITE,
)
def discard_template(
    templateId: UUID, revision: Annotated[int, Query(ge=1)], db: DB, token: Token = None
):
    row = template_access(db, token, templateId)
    if row.revision != revision:
        raise HTTPException(409, "REVISION_CONFLICT")
    row.discarded_at = datetime.now(UTC)
    db.commit()
