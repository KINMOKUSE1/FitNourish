from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Security

from app.auth import DB, error_responses, session_cookie
from app.progress.report import progress_view
from app.progress.schemas import ProgressView, WindowDays
from app.student_access import subject

router = APIRouter(prefix="/api/v1", responses=error_responses(401, 403, 404, 422))
Token = Annotated[str | None, Security(session_cookie)]


@router.get(
    "/students/{studentId}/progress",
    response_model=ProgressView,
    operation_id="getStudentProgress",
)
def progress(
    studentId: UUID,
    db: DB,
    token: Token = None,
    days: WindowDays = WindowDays.week,
    relationshipId: UUID | None = None,
):
    relation = subject(db, token, studentId, relationshipId)
    return progress_view(db, studentId, days, relation)
