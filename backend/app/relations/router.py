import base64
import binascii
import secrets
from datetime import UTC, datetime
from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Header, HTTPException, Query, Security
from sqlalchemy import or_, select
from sqlalchemy.orm import Session

from app.auth import DB, WRITE, current_account, digest, error_responses, session_cookie
from app.models import Account
from app.relations.models import (
    CoachProfile,
    Invitation,
    Notification,
    Relationship,
    RequestReceipt,
)
from app.relations.schemas import (
    CoachProfileData,
    CoachProfileView,
    ConfirmEnd,
    Invite,
    InviteAccept,
    InviteCode,
    InviteCreate,
    InvitePage,
    InvitePreview,
    NotificationPage,
    RelationshipData,
    RelationshipPage,
)

router = APIRouter(prefix="/api/v1", responses=error_responses(401, 403, 404, 409, 422))
Token = Annotated[str | None, Security(session_cookie)]


def actor(
    db: Session, token: str | None, roles: set[str], *, lock: bool = True
) -> Account:
    account = current_account(db, token, lock=lock)
    if account.must_change_password:
        raise HTTPException(403, "PASSWORD_CHANGE_REQUIRED")
    if account.role not in roles:
        raise HTTPException(403, "ROLE_FORBIDDEN")
    return account


@router.get(
    "/me/coach-profile", response_model=CoachProfileView, operation_id="getCoachProfile"
)
def get_profile(db: DB, token: Token = None):
    account = actor(db, token, {"coach"})
    profile = db.get(CoachProfile, account.id)
    return {
        "displayName": profile.display_name if profile else "",
        "introduction": profile.introduction if profile else "",
    }


@router.put(
    "/me/coach-profile",
    response_model=CoachProfileData,
    operation_id="updateCoachProfile",
    dependencies=WRITE,
)
def put_profile(body: CoachProfileData, db: DB, token: Token = None):
    account = actor(db, token, {"coach"})
    profile = db.get(CoachProfile, account.id)
    if profile is None:
        profile = CoachProfile(coach_id=account.id)
        db.add(profile)
    profile.display_name = body.displayName
    profile.introduction = body.introduction
    db.commit()
    return body


Limit = Annotated[int, Query(ge=1, le=100)]
Cursor = Annotated[str | None, Query(max_length=100)]
Key = Annotated[str, Header(alias="Idempotency-Key", min_length=1, max_length=200)]


def page(db, statement, model, limit, cursor):
    if cursor:
        try:
            position = UUID(
                bytes=base64.b64decode(cursor, altchars=b"-_", validate=True)
            )
        except (ValueError, binascii.Error):
            raise HTTPException(422, "INVALID_CURSOR") from None
        statement = statement.where(model.id > position)
    rows = list(db.scalars(statement.order_by(model.id).limit(limit + 1)))
    return rows[:limit], (
        base64.urlsafe_b64encode(rows[limit - 1].id.bytes).decode()
        if len(rows) > limit
        else None
    )


def invite_data(invitation):
    return {
        "id": invitation.id,
        "expiresAt": invitation.expires_at,
        "revokedAt": invitation.revoked_at,
        "consumedAt": invitation.consumed_at,
    }


def relation_data(db, relation):
    profile = db.get(CoachProfile, relation.coach_id)
    return {
        "id": relation.id,
        "coachId": relation.coach_id,
        "studentId": relation.student_id,
        "startedAt": relation.started_at,
        "endedAt": relation.ended_at,
        "endedBy": relation.ended_by,
        "coachDisplayName": profile.display_name if profile else "",
    }


def current_relation(db, student_id):
    return db.scalar(
        select(Relationship).where(
            Relationship.student_id == student_id, Relationship.ended_at.is_(None)
        )
    )


def valid_invitation(db, code, lock=False):
    query = select(Invitation).where(Invitation.code_digest == digest(code))
    if lock:
        query = query.with_for_update()
    invitation = db.scalar(query)
    if invitation is None:
        raise HTTPException(404, "RESOURCE_NOT_FOUND")
    coach = db.get(Account, invitation.coach_id)
    if (
        invitation.revoked_at is not None
        or invitation.consumed_at is not None
        or invitation.expires_at <= datetime.now(UTC)
        or coach is None
        or coach.disabled_at is not None
        or coach.must_change_password
    ):
        raise HTTPException(409, "INVITATION_INVALID")
    return invitation


@router.post(
    "/invitations",
    status_code=201,
    response_model=Invite,
    operation_id="createInvite",
    dependencies=WRITE,
)
def create_invite(body: InviteCreate, db: DB, token: Token = None):
    account = actor(db, token, {"coach"})
    if db.get(CoachProfile, account.id) is None:
        raise HTTPException(422, "PROFILE_INCOMPLETE")
    if body.expiresAt <= datetime.now(UTC):
        raise HTTPException(422, "INVALID_EXPIRY")
    code = secrets.token_urlsafe(32)
    invitation = Invitation(
        coach_id=account.id, code_digest=digest(code), expires_at=body.expiresAt
    )
    db.add(invitation)
    db.commit()
    return {**invite_data(invitation), "code": code}


@router.get("/invitations", response_model=InvitePage, operation_id="listInvites")
def list_invites(db: DB, token: Token = None, limit: Limit = 20, cursor: Cursor = None):
    account = actor(db, token, {"coach"})
    rows, next_cursor = page(
        db,
        select(Invitation).where(Invitation.coach_id == account.id),
        Invitation,
        limit,
        cursor,
    )
    return {"items": [invite_data(row) for row in rows], "nextCursor": next_cursor}


@router.post(
    "/invitations/preview",
    response_model=InvitePreview,
    operation_id="previewInvite",
    dependencies=WRITE,
)
def preview_invite(body: InviteCode, db: DB, token: Token = None):
    account = actor(db, token, {"student"})
    invitation = valid_invitation(db, body.code)
    profile = db.get(CoachProfile, invitation.coach_id)
    if profile is None:
        raise HTTPException(409, "INVITATION_INVALID")
    current = current_relation(db, account.id)
    previous_profile = db.get(CoachProfile, current.coach_id) if current else None
    return {
        "coachId": invitation.coach_id,
        "displayName": profile.display_name,
        "introduction": profile.introduction,
        "currentRelationshipId": current.id if current else None,
        "currentCoachDisplayName": previous_profile.display_name
        if previous_profile
        else None,
        "sharingNotice": (
            "新教练可读取档案、身体测量、训练与饮食历史实绩；照片须逐张授权。"
            "旧计划、聊天、记录反馈及私人备注不共享。"
            "教练资质为本人自述，未经平台认证。"
        ),
        "changeNotice": (
            "确认后结束原关系，原教练失去档案、实绩、照片及记录反馈访问权；"
            "旧私聊双方只读。旧计划停止，今天未开始和未来任务移除，"
            "已记录部分及原计划由学员保留。取消不会改变关系。"
        ),
    }


def notify(db, relation, kind):
    for account_id in (relation.coach_id, relation.student_id):
        db.add(
            Notification(
                recipient_id=account_id, relationship_id=relation.id, event_type=kind
            )
        )


def finish(db, relation, actor_id):
    relation.ended_at = datetime.now(UTC)
    relation.ended_by = actor_id
    notify(db, relation, "relationship_ended")


@router.post(
    "/invitations/accept",
    status_code=201,
    response_model=RelationshipData,
    operation_id="acceptInvite",
    dependencies=WRITE,
)
def accept_invite(body: InviteAccept, db: DB, key: Key, token: Token = None):
    # current_account locks the stable student row before invitation/relationship.
    account = actor(db, token, {"student"})
    request_digest = digest(body.model_dump_json())
    receipt = db.scalar(
        select(RequestReceipt).where(
            RequestReceipt.account_id == account.id,
            RequestReceipt.operation == "acceptInvite",
            RequestReceipt.key == key,
        )
    )
    if receipt:
        if receipt.request_digest != request_digest:
            raise HTTPException(409, "KEY_REUSED")
        relation = db.get(Relationship, receipt.resource_id)
        if relation is None or relation.ended_at is not None:
            raise HTTPException(409, "RELATIONSHIP_CHANGED")
        return relation_data(db, relation)
    invitation = valid_invitation(db, body.code, lock=True)
    current = current_relation(db, account.id)
    if (current.id if current else None) != body.expectedRelationshipId:
        raise HTTPException(409, "RELATIONSHIP_CHANGED")
    if current:
        finish(db, current, account.id)
        db.flush()
    invitation.consumed_at = datetime.now(UTC)
    relation = Relationship(
        invitation_id=invitation.id, coach_id=invitation.coach_id, student_id=account.id
    )
    db.add(relation)
    db.flush()
    notify(db, relation, "relationship_started")
    db.add(
        RequestReceipt(
            account_id=account.id,
            operation="acceptInvite",
            key=key,
            request_digest=request_digest,
            resource_id=relation.id,
        )
    )
    db.commit()
    return relation_data(db, relation)


@router.get(
    "/relationships", response_model=RelationshipPage, operation_id="listRelationships"
)
def list_relationships(
    db: DB, token: Token = None, limit: Limit = 20, cursor: Cursor = None
):
    account = actor(db, token, {"coach", "student"})
    query = select(Relationship).where(
        or_(Relationship.coach_id == account.id, Relationship.student_id == account.id)
    )
    rows, next_cursor = page(db, query, Relationship, limit, cursor)
    return {
        "items": [relation_data(db, row) for row in rows],
        "nextCursor": next_cursor,
    }


@router.delete(
    "/invitations/{invitationId}",
    status_code=204,
    operation_id="revokeInvite",
    dependencies=WRITE,
)
def revoke_invite(invitationId: UUID, db: DB, token: Token = None):
    account = actor(db, token, {"coach"})
    invitation = db.scalar(
        select(Invitation)
        .where(Invitation.id == invitationId, Invitation.coach_id == account.id)
        .with_for_update()
    )
    if invitation is None:
        raise HTTPException(404, "RESOURCE_NOT_FOUND")
    if invitation.consumed_at is not None:
        raise HTTPException(409, "INVITATION_INVALID")
    if invitation.revoked_at is None:
        invitation.revoked_at = datetime.now(UTC)
        db.commit()


@router.post(
    "/relationships/{relationshipId}/end",
    status_code=204,
    operation_id="endRelationship",
    dependencies=WRITE,
)
def end_relation(relationshipId: UUID, body: ConfirmEnd, db: DB, token: Token = None):
    account = actor(db, token, {"coach", "student"}, lock=False)
    relation = db.get(Relationship, relationshipId)
    if relation is None or account.id not in (relation.coach_id, relation.student_id):
        raise HTTPException(404, "RESOURCE_NOT_FOUND")
    # Resolve target without locking the coach: foreign-key notification inserts
    # acquire a coach KEY SHARE lock. Student-first ordering avoids a cycle.
    db.scalar(
        select(Account).where(Account.id == relation.student_id).with_for_update()
    )
    account = actor(db, token, {"coach", "student"})
    db.refresh(relation)
    if relation.ended_at is None:
        finish(db, relation, account.id)
        db.commit()


@router.get(
    "/notifications", response_model=NotificationPage, operation_id="listNotifications"
)
def list_notifications(
    db: DB, token: Token = None, limit: Limit = 20, cursor: Cursor = None
):
    account = actor(db, token, {"coach", "student", "admin"})
    rows, next_cursor = page(
        db,
        select(Notification).where(Notification.recipient_id == account.id),
        Notification,
        limit,
        cursor,
    )
    return {
        "items": [
            {
                "id": row.id,
                "relationshipId": row.relationship_id,
                "kind": row.event_type,
                "createdAt": row.created_at,
                "readAt": row.read_at,
            }
            for row in rows
        ],
        "nextCursor": next_cursor,
    }


@router.put(
    "/notifications/{notificationId}/read",
    status_code=204,
    operation_id="readNotification",
    dependencies=WRITE,
)
def read_notification(notificationId: UUID, db: DB, token: Token = None):
    account = actor(db, token, {"coach", "student", "admin"})
    notification = db.scalar(
        select(Notification).where(
            Notification.id == notificationId, Notification.recipient_id == account.id
        )
    )
    if notification is None:
        raise HTTPException(404, "RESOURCE_NOT_FOUND")
    if notification.read_at is None:
        notification.read_at = datetime.now(UTC)
        db.commit()


@router.get(
    "/admin/relationships",
    response_model=RelationshipPage,
    operation_id="adminListRelationships",
)
def admin_relationships(
    db: DB, token: Token = None, limit: Limit = 20, cursor: Cursor = None
):
    actor(db, token, {"admin"})
    rows, next_cursor = page(db, select(Relationship), Relationship, limit, cursor)
    return {
        "items": [relation_data(db, row) for row in rows],
        "nextCursor": next_cursor,
    }
