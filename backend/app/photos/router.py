from datetime import UTC, date, datetime
from hashlib import sha256
from typing import Annotated, Literal
from uuid import UUID, uuid4
from zoneinfo import ZoneInfo

from fastapi import APIRouter, Form, Header, HTTPException, Security, UploadFile
from fastapi.responses import Response
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError

from app.auth import DB, WRITE, current_account, error_responses, session_cookie
from app.idempotency import Intent
from app.pagination import Cursor, Limit, page
from app.photos import storage
from app.photos.models import Photo, PhotoGrant
from app.photos.schemas import Angle, PhotoPage, PhotoView
from app.relations.models import Relationship
from app.student_access import require_role, subject

router = APIRouter(
    prefix="/api/v1", responses=error_responses(401, 403, 404, 409, 413, 422, 503)
)
Token = Annotated[str | None, Security(session_cookie)]


def current_relation(db, student_id):
    return db.scalar(
        select(Relationship).where(
            Relationship.student_id == student_id, Relationship.ended_at.is_(None)
        )
    )


def view(db, row, relation=None):
    if relation is None:
        relation = current_relation(db, row.student_id)
    grant = db.get(PhotoGrant, (row.id, relation.id)) if relation else None
    return {
        "id": row.id,
        "takenOn": row.taken_on,
        "angle": row.angle,
        "width": row.width,
        "height": row.height,
        "createdAt": row.created_at,
        "sharedWithCurrentCoach": grant is not None and grant.revoked_at is None,
    }


def access(db, token, identifier):
    actor = current_account(db, token, lock=False)
    if actor.must_change_password:
        raise HTTPException(403, "PASSWORD_CHANGE_REQUIRED")
    if actor.role not in ("student", "coach"):
        raise HTTPException(403, "ROLE_FORBIDDEN")
    row = db.get(Photo, identifier)
    if row is None or row.deleted_at is not None:
        raise HTTPException(404, "RESOURCE_NOT_FOUND")
    relation = subject(db, token, row.student_id)
    db.refresh(row)
    if row.deleted_at is not None:
        raise HTTPException(404, "RESOURCE_NOT_FOUND")
    if relation is not None:
        grant = db.get(PhotoGrant, (row.id, relation.id))
        if grant is None or grant.revoked_at is not None:
            raise HTTPException(404, "RESOURCE_NOT_FOUND")
    return row


@router.post(
    "/students/{studentId}/photos",
    status_code=201,
    response_model=PhotoView,
    operation_id="uploadPhoto",
    dependencies=WRITE,
)
def upload_photo(
    studentId: UUID,
    file: UploadFile,
    takenOn: Annotated[date, Form()],
    angle: Annotated[Angle, Form()],
    db: DB,
    key: Annotated[str, Header(alias="Idempotency-Key", min_length=1, max_length=200)],
    token: Token = None,
):
    actor = require_role(db, token, lock=False)
    if actor.id != studentId:
        raise HTTPException(404, "RESOURCE_NOT_FOUND")
    if takenOn > datetime.now(ZoneInfo("Asia/Shanghai")).date():
        raise HTTPException(422, "FUTURE_PHOTO_DATE")
    data = file.file.read(storage.MAX_BYTES + 1)
    original, thumbnail, width, height = storage.prepare(data)
    actor = require_role(db, token)
    intent = Intent.from_payload(
        actor.id,
        "uploadPhoto",
        key,
        {
            "takenOn": takenOn.isoformat(),
            "angle": angle,
            "content": sha256(data).hexdigest(),
        },
    )
    prior = intent.recall(db)
    if prior is not None:
        existing = db.get(Photo, prior)
        if existing is None or existing.deleted_at is not None:
            raise HTTPException(409, "RESOURCE_ARCHIVED")
        return view(db, existing)
    relationship = current_relation(db, studentId)
    if (
        relationship
        and takenOn
        < relationship.started_at.astimezone(ZoneInfo("Asia/Shanghai")).date()
    ):
        relationship = None
    row = Photo(
        id=uuid4(),
        student_id=studentId,
        relationship_id=relationship.id if relationship else None,
        taken_on=takenOn,
        angle=angle,
        width=width,
        height=height,
    )
    storage.store(row.id, original, thumbnail)
    try:
        db.add(row)
        db.flush()
        if relationship is not None:
            db.add(PhotoGrant(photo_id=row.id, relationship_id=relationship.id))
        intent.record(db, row.id)
        db.commit()
    except Exception as error:
        db.rollback()
        storage.remove(row.id)
        if isinstance(error, IntegrityError):
            raise HTTPException(409, "PHOTO_ALREADY_EXISTS") from None
        raise
    return view(db, row)


@router.get(
    "/students/{studentId}/photos", response_model=PhotoPage, operation_id="listPhotos"
)
def list_photos(
    studentId: UUID,
    db: DB,
    token: Token = None,
    relationshipId: UUID | None = None,
    angle: Angle | None = None,
    limit: Limit = 30,
    cursor: Cursor = None,
):
    relation = subject(db, token, studentId, relationshipId)
    statement = select(Photo).where(
        Photo.student_id == studentId, Photo.deleted_at.is_(None)
    )
    if relation is not None:
        statement = statement.where(
            select(PhotoGrant.photo_id)
            .where(
                PhotoGrant.photo_id == Photo.id,
                PhotoGrant.relationship_id == relation.id,
                PhotoGrant.revoked_at.is_(None),
            )
            .exists()
        )
    if angle is not None:
        statement = statement.where(Photo.angle == angle)
    rows, next_cursor = page(db, statement, Photo, limit, cursor)
    current = relation or current_relation(db, studentId)
    return {
        "items": [view(db, row, current) for row in rows],
        "currentRelationshipId": current.id if current else None,
        "nextCursor": next_cursor,
    }


def owned(db, token, identifier):
    student = require_role(db, token)
    row = db.get(Photo, identifier)
    if row is None or row.student_id != student.id:
        raise HTTPException(404, "RESOURCE_NOT_FOUND")
    return row


@router.put(
    "/photos/{photoId}/grants/{relationshipId}",
    response_model=PhotoView,
    operation_id="grantPhoto",
    dependencies=WRITE,
)
def grant_photo(
    photoId: UUID,
    relationshipId: UUID,
    db: DB,
    key: Annotated[str, Header(alias="Idempotency-Key", min_length=1, max_length=200)],
    token: Token = None,
):
    row = owned(db, token, photoId)
    if row.deleted_at is not None:
        raise HTTPException(404, "RESOURCE_NOT_FOUND")
    relationship = current_relation(db, row.student_id)
    if relationship is None or relationship.id != relationshipId:
        raise HTTPException(409, "RELATIONSHIP_CHANGED")
    intent = Intent.from_payload(
        row.student_id,
        "grantPhoto",
        key,
        {"photoId": str(photoId), "relationshipId": str(relationshipId)},
    )
    if intent.recall(db) is not None:
        return view(db, row, relationship)
    grant = db.get(PhotoGrant, (row.id, relationshipId))
    if grant is None:
        db.add(PhotoGrant(photo_id=row.id, relationship_id=relationshipId))
    else:
        grant.revoked_at = None
        grant.granted_at = datetime.now(UTC)
    intent.record(db, row.id)
    db.commit()
    return view(db, row, relationship)


@router.delete(
    "/photos/{photoId}/grants/{relationshipId}",
    status_code=204,
    operation_id="revokePhoto",
    dependencies=WRITE,
)
def revoke_photo(photoId: UUID, relationshipId: UUID, db: DB, token: Token = None):
    row = owned(db, token, photoId)
    grant = db.get(PhotoGrant, (row.id, relationshipId))
    if grant is not None:
        grant.revoked_at = datetime.now(UTC)
    db.commit()


@router.delete(
    "/photos/{photoId}", status_code=204, operation_id="deletePhoto", dependencies=WRITE
)
def delete_photo(photoId: UUID, db: DB, token: Token = None):
    row = owned(db, token, photoId)
    row.deleted_at = row.deleted_at or datetime.now(UTC)
    db.commit()
    try:
        storage.remove(row.id)
    except OSError:
        raise HTTPException(503, "FILE_STORAGE_UNAVAILABLE") from None


@router.get(
    "/photos/{photoId}/content",
    operation_id="getPhotoContent",
    response_class=Response,
    responses={200: {"content": {"image/webp": {}}}},
)
def content(
    photoId: UUID,
    db: DB,
    variant: Literal["original", "thumbnail"] = "thumbnail",
    token: Token = None,
):
    access(db, token, photoId)
    try:
        data = storage.location(photoId, variant).read_bytes()
    except OSError:
        raise HTTPException(503, "FILE_STORAGE_UNAVAILABLE") from None
    return Response(
        data,
        media_type="image/webp",
        headers={
            "Cache-Control": "private, no-store",
            "X-Content-Type-Options": "nosniff",
        },
    )
