from fastapi import HTTPException
from fastapi.responses import Response
from sqlalchemy import select

from app.auth import current_account
from app.models import Account
from app.photos import storage
from app.relations.models import Relationship
from app.student_access import require_role, subject


def owner(db, token, *, lock=True):
    actor = current_account(db, token, lock=False)
    if actor.role not in ("student", "coach"):
        raise HTTPException(403, "ROLE_FORBIDDEN")
    return require_role(db, token, actor.role, lock=lock)


def locked_coach(db, identifier):
    coach = db.scalar(
        select(Account)
        .where(
            Account.id == identifier,
            Account.role == "coach",
        )
        .with_for_update()
        .execution_options(populate_existing=True)
    )
    if coach is None or coach.disabled_at is not None or coach.must_change_password:
        raise HTTPException(404, "RESOURCE_NOT_FOUND")


def access(db, token, account_id):
    actor = owner(db, token, lock=False)
    if actor.id == account_id:
        owner(db, token)
        return
    target = db.get(Account, account_id)
    if target is None:
        raise HTTPException(404, "RESOURCE_NOT_FOUND")
    if target.role == "student" and actor.role == "coach":
        subject(db, token, account_id)
        return
    if target.role == "coach" and actor.role == "student":
        actor = require_role(db, token)
        relation = db.scalar(
            select(Relationship).where(
                Relationship.student_id == actor.id,
                Relationship.coach_id == account_id,
                Relationship.ended_at.is_(None),
            )
        )
        if relation is not None:
            locked_coach(db, account_id)
            return
    raise HTTPException(404, "RESOURCE_NOT_FOUND")


def image_response(identifier):
    try:
        data = storage.location(identifier, "thumbnail").read_bytes()
    except OSError:
        raise HTTPException(503, "FILE_STORAGE_UNAVAILABLE") from None
    return Response(
        data,
        media_type="image/webp",
        headers={
            "Cache-Control": "no-store",
            "X-Content-Type-Options": "nosniff",
        },
    )
