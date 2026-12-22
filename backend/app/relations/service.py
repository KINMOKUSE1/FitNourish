from datetime import UTC, datetime

from fastapi import HTTPException
from sqlalchemy import select

from app.auth import digest
from app.models import Account
from app.relations.models import Invitation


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
