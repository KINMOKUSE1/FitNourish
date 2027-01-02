import base64
import binascii
import secrets
from datetime import UTC, datetime
from typing import Annotated, Literal
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Query, Security
from pydantic import BaseModel, ConfigDict, EmailStr, Field
from sqlalchemy import select, update

from app.auth import (
    DB,
    WRITE,
    current_account,
    error_responses,
    passwords,
    session_cookie,
)
from app.models import Account, LoginSession

router = APIRouter(prefix="/api/v1/admin", tags=["admin"])


def administrator(
    db: DB, fn_session: Annotated[str | None, Security(session_cookie)] = None
):
    account = current_account(db, fn_session)
    require_administrator(account)
    return account


def require_administrator(account: Account):
    if account.must_change_password:
        raise HTTPException(403, "PASSWORD_CHANGE_REQUIRED")
    if account.role != "admin":
        raise HTTPException(403, "FORBIDDEN")


ADMIN = Annotated[Account, Depends(administrator)]


class AdminAccount(BaseModel):
    id: UUID
    email: EmailStr
    role: Literal["coach", "student", "admin"]
    createdAt: datetime
    disabledAt: datetime | None
    mustChangePassword: bool


class AccountPage(BaseModel):
    items: list[AdminAccount]
    nextCursor: str | None


def summary(account: Account) -> AdminAccount:
    return AdminAccount(
        id=account.id,
        email=account.email_key,
        role=account.role,  # type: ignore[arg-type]
        createdAt=account.created_at,
        disabledAt=account.disabled_at,
        mustChangePassword=account.must_change_password,
    )


@router.get(
    "/accounts",
    response_model=AccountPage,
    operation_id="listAdminAccounts",
    responses=error_responses(401, 403, 422),
)
def list_accounts(
    db: DB,
    admin: ADMIN,
    limit: Annotated[int, Query(ge=1, le=100)] = 25,
    cursor: Annotated[str | None, Query(max_length=100)] = None,
    q: Annotated[str, Query(max_length=320)] = "",
    role: Literal["coach", "student", "admin"] | None = None,
    status: Literal["active", "disabled"] | None = None,
):
    query = select(Account)
    if q:
        query = query.where(Account.email_key.contains(q.lower(), autoescape=True))
    if role:
        query = query.where(Account.role == role)
    if status:
        query = query.where(
            Account.disabled_at.is_(None)
            if status == "active"
            else Account.disabled_at.is_not(None)
        )
    if cursor:
        try:
            after = UUID(bytes=base64.b64decode(cursor, altchars=b"-_", validate=True))
        except (ValueError, binascii.Error):
            raise HTTPException(422, "INVALID_CURSOR") from None
        query = query.where(Account.id > after)
    accounts = list(db.scalars(query.order_by(Account.id).limit(limit + 1)))
    return AccountPage(
        items=[summary(account) for account in accounts[:limit]],
        nextCursor=base64.urlsafe_b64encode(accounts[limit - 1].id.bytes).decode()
        if len(accounts) > limit
        else None,
    )


class AccountStatus(BaseModel):
    model_config = ConfigDict(extra="forbid")
    disabled: Annotated[bool, Field(strict=True)]


def managed_account(
    account_id: UUID,
    db: DB,
    fn_session: Annotated[str | None, Security(session_cookie)] = None,
) -> tuple[Account, Account]:
    actor = current_account(db, fn_session, lock=False)
    require_administrator(actor)
    # Both actor and target are stable account rows. Acquire them in UUID order
    # before rechecking identity so administrators cannot deadlock each other.
    accounts = {
        account.id: account
        for account in db.scalars(
            select(Account)
            .where(Account.id.in_([actor.id, account_id]))
            .order_by(Account.id)
            .with_for_update()
            .execution_options(populate_existing=True)
        )
    }
    actor = current_account(db, fn_session)
    require_administrator(actor)
    if account_id not in accounts:
        raise HTTPException(404, "ACCOUNT_NOT_FOUND")
    return actor, accounts[account_id]


MANAGED = Annotated[tuple[Account, Account], Depends(managed_account)]


def revoke_sessions(db, account_id: UUID):
    db.execute(
        update(LoginSession)
        .where(LoginSession.account_id == account_id, LoginSession.revoked_at.is_(None))
        .values(revoked_at=datetime.now(UTC))
    )


@router.patch(
    "/accounts/{account_id}/status",
    response_model=AdminAccount,
    operation_id="setAccountStatus",
    responses=error_responses(401, 403, 404, 409, 422),
    dependencies=WRITE,
)
def set_status(account_id: UUID, body: AccountStatus, db: DB, managed: MANAGED):
    admin, account = managed
    if account_id == admin.id and body.disabled:
        raise HTTPException(409, "CANNOT_DISABLE_SELF")
    account.disabled_at = (
        (account.disabled_at or datetime.now(UTC)) if body.disabled else None
    )
    if body.disabled:
        revoke_sessions(db, account.id)
    db.commit()
    return summary(account)


class TemporaryCredential(BaseModel):
    temporaryCredential: str


@router.post(
    "/accounts/{account_id}/password-reset",
    response_model=TemporaryCredential,
    operation_id="resetAccountPassword",
    responses=error_responses(401, 403, 404, 422),
    dependencies=WRITE,
)
def reset_password(account_id: UUID, db: DB, managed: MANAGED):
    _, account = managed
    temporary = secrets.token_urlsafe(24)
    account.password_hash = passwords.hash(temporary)
    account.must_change_password = True
    revoke_sessions(db, account.id)
    db.commit()
    return TemporaryCredential(temporaryCredential=temporary)
