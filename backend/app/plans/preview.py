from datetime import UTC, datetime, timedelta
from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, HTTPException, Security

from app.auth import DB, WRITE, error_responses, session_cookie
from app.plans.models import DeliveryPreview
from app.plans.preview_service import preview_state
from app.plans.schemas import PreviewInput, PreviewView
from app.plans.service import access

router = APIRouter(prefix="/api/v1", responses=error_responses(401, 403, 404, 409, 422))
Token = Annotated[str | None, Security(session_cookie)]


@router.post(
    "/drafts/{draftId}/preview",
    response_model=PreviewView,
    operation_id="previewPlanDelivery",
    dependencies=WRITE,
)
def preview(draftId: UUID, body: PreviewInput, db: DB, token: Token = None):
    draft = access(db, token, draftId)
    if draft.revision != body.draftRevision:
        raise HTTPException(409, "REVISION_CONFLICT")
    result, fingerprint = preview_state(
        db, draft, body.effectiveFrom, body.riskAcknowledgement, body.replaceVersionId
    )
    if result["conflicts"]:
        return {**result, "previewId": None, "expiresAt": None}
    row = DeliveryPreview(
        draft_id=draft.id,
        effective_from=body.effectiveFrom,
        basis={
            "fingerprint": fingerprint,
            "riskAcknowledgement": body.riskAcknowledgement,
            "replaceVersionId": str(body.replaceVersionId)
            if body.replaceVersionId
            else None,
        },
        expires_at=datetime.now(UTC) + timedelta(minutes=10),
    )
    db.add(row)
    db.commit()
    return {**result, "previewId": row.id, "expiresAt": row.expires_at}
