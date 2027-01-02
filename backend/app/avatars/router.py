from datetime import UTC, datetime
from hashlib import sha256
from typing import Annotated
from uuid import UUID, uuid4

from fastapi import APIRouter, Form, Header, HTTPException, Security, UploadFile
from fastapi.responses import Response
from pydantic import BaseModel
from sqlalchemy import select

from app.auth import DB, WRITE, error_responses, session_cookie
from app.avatars.models import Avatar
from app.avatars.service import access, image_response, locked_coach, owner
from app.idempotency import Intent
from app.photos import storage
from app.relations.schemas import InviteCode
from app.relations.service import valid_invitation
from app.student_access import require_role

router = APIRouter(
    prefix="/api/v1", responses=error_responses(401, 403, 404, 409, 413, 422, 503)
)
Token = Annotated[str | None, Security(session_cookie)]
Key = Annotated[str, Header(alias="Idempotency-Key", min_length=1, max_length=200)]


class AvatarView(BaseModel):
    id: UUID | None
    width: int | None
    height: int | None


def view(row):
    return {
        "id": row.id if row else None,
        "width": row.width if row else None,
        "height": row.height if row else None,
    }


@router.get(
    "/accounts/{accountId}/avatar", response_model=AvatarView, operation_id="getAvatar"
)
def get_avatar(accountId: UUID, db: DB, token: Token = None):
    access(db, token, accountId)
    return view(db.get(Avatar, accountId))


@router.put(
    "/me/avatar",
    response_model=AvatarView,
    operation_id="uploadAvatar",
    dependencies=WRITE,
)
def upload_avatar(
    file: UploadFile,
    db: DB,
    key: Key,
    expectedAvatarId: Annotated[UUID | None, Form()] = None,
    token: Token = None,
):
    owner(db, token, lock=False)
    data = file.file.read(storage.MAX_BYTES + 1)
    original, thumbnail, width, height = storage.prepare(data)
    actor = owner(db, token)
    intent = Intent.from_payload(
        actor.id,
        "uploadAvatar",
        key,
        {
            "expectedAvatarId": str(expectedAvatarId) if expectedAvatarId else None,
            "content": sha256(data).hexdigest(),
        },
    )
    prior = intent.recall(db)
    row = db.get(Avatar, actor.id)
    if prior is not None:
        if row is None or row.id != prior:
            raise HTTPException(409, "RESOURCE_ARCHIVED")
        if expectedAvatarId is not None:
            cleanup(expectedAvatarId)
        return view(row)
    previous = row.id if row else None
    if previous != expectedAvatarId:
        raise HTTPException(409, "REVISION_CONFLICT")
    identifier = uuid4()
    storage.store(identifier, original, thumbnail)
    try:
        if row is None:
            row = Avatar(owner_id=actor.id)
            db.add(row)
        row.id = identifier
        row.width, row.height = width, height
        row.updated_at = datetime.now(UTC)
        intent.record(db, identifier)
        db.commit()
    except Exception:
        db.rollback()
        storage.remove(identifier)
        raise
    if previous is not None:
        cleanup(previous)
    return view(row)


def cleanup(identifier):
    try:
        storage.remove(identifier)
    except OSError:
        raise HTTPException(503, "FILE_STORAGE_UNAVAILABLE") from None


@router.delete(
    "/me/avatar", status_code=204, operation_id="clearAvatar", dependencies=WRITE
)
def clear_avatar(expectedAvatarId: UUID, db: DB, key: Key, token: Token = None):
    actor = owner(db, token)
    intent = Intent.from_payload(
        actor.id, "clearAvatar", key, {"expectedAvatarId": str(expectedAvatarId)}
    )
    if intent.recall(db) is not None:
        cleanup(expectedAvatarId)
        return
    row = db.get(Avatar, actor.id)
    if row is None or row.id != expectedAvatarId:
        raise HTTPException(409, "REVISION_CONFLICT")
    db.delete(row)
    intent.record(db, expectedAvatarId)
    db.commit()
    cleanup(expectedAvatarId)


@router.get(
    "/avatars/{avatarId}/content",
    operation_id="getAvatarContent",
    response_class=Response,
    responses={200: {"content": {"image/webp": {}}}},
)
def content(avatarId: UUID, db: DB, token: Token = None):
    owner(db, token, lock=False)
    row = db.scalar(select(Avatar).where(Avatar.id == avatarId))
    if row is None:
        raise HTTPException(404, "RESOURCE_NOT_FOUND")
    access(db, token, row.owner_id)
    row = db.scalar(
        select(Avatar)
        .where(Avatar.id == avatarId)
        .execution_options(populate_existing=True)
    )
    if row is None:
        raise HTTPException(404, "RESOURCE_NOT_FOUND")
    return image_response(row.id)


@router.post(
    "/invitations/avatar",
    operation_id="getInviteAvatar",
    response_class=Response,
    responses={200: {"content": {"image/webp": {}}}},
    dependencies=WRITE,
)
def invite_avatar(body: InviteCode, db: DB, token: Token = None):
    require_role(db, token)
    invitation = valid_invitation(db, body.code)
    locked_coach(db, invitation.coach_id)
    db.refresh(invitation)
    valid_invitation(db, body.code)
    row = db.get(Avatar, invitation.coach_id)
    if row is None:
        raise HTTPException(404, "RESOURCE_NOT_FOUND")
    return image_response(row.id)
