from fastapi import HTTPException
from sqlalchemy import select

from app.auth import current_account
from app.models import Account
from app.relations.models import Relationship


def require_role(db, token, role="student", *, lock=True):
    account = current_account(db, token, lock=lock)
    if account.must_change_password:
        raise HTTPException(403, "PASSWORD_CHANGE_REQUIRED")
    if account.role != role:
        raise HTTPException(403, "ROLE_FORBIDDEN")
    return account


def coached_student(db, token, student_id, expected=None):
    require_role(db, token, "coach", lock=False)
    student = db.scalar(
        select(Account)
        .where(Account.id == student_id, Account.role == "student")
        .with_for_update()
    )
    if student is None:
        raise HTTPException(404, "RESOURCE_NOT_FOUND")
    coach = require_role(db, token, "coach")
    relation = db.scalar(
        select(Relationship).where(
            Relationship.student_id == student_id,
            Relationship.coach_id == coach.id,
            Relationship.ended_at.is_(None),
        )
    )
    if relation is None:
        raise HTTPException(404, "RESOURCE_NOT_FOUND")
    if expected is not None and relation.id != expected:
        raise HTTPException(409, "RELATIONSHIP_CHANGED")
    return relation


def subject(db, token, student_id, expected=None):
    actor = current_account(db, token, lock=False)
    if actor.role == "student":
        actor = require_role(db, token)
        if actor.id != student_id:
            raise HTTPException(404, "RESOURCE_NOT_FOUND")
        return None
    if actor.role == "coach":
        return coached_student(db, token, student_id, expected)
    raise HTTPException(403, "ROLE_FORBIDDEN")
