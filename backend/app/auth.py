import hashlib
import secrets
from datetime import UTC, datetime, timedelta
from functools import lru_cache
from typing import Annotated, Any, Literal

from argon2 import PasswordHasher
from argon2.exceptions import VerificationError
from fastapi import (
    Cookie,
    Depends,
    FastAPI,
    Header,
    HTTPException,
    Request,
    Response,
    Security,
)
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from fastapi.security import APIKeyCookie
from sqlalchemy import create_engine, select, update
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session
from starlette.types import ASGIApp, Receive, Scope, Send

from app.business_time import identify_account, request_clock
from app.config import Settings
from app.models import Account, LoginSession
from app.schemas import ApiError, Identity, Login, PasswordChange, Signup

settings = Settings()


@lru_cache
def get_engine():
    if not settings.database_url:
        raise RuntimeError("Set DATABASE_URL to a PostgreSQL connection URL")
    return create_engine(
        settings.database_url, pool_pre_ping=True, hide_parameters=True
    )


passwords = PasswordHasher()


def error_responses(*statuses: int) -> dict[int | str, dict[str, Any]]:
    return {status: {"model": ApiError} for status in statuses}


COOKIE_HEADER = {
    "Set-Cookie": {
        "schema": {"type": "string"},
        "description": "Set or clear the HttpOnly fn_session cookie",
    }
}
app = FastAPI(title="FitNourish", version="0.1.0")
session_cookie = APIKeyCookie(
    name="fn_session", scheme_name="session", auto_error=False
)


def write_intent(
    x_fitnourish_request: Annotated[
        Literal["web"], Header(alias="X-FitNourish-Request")
    ],
):
    pass


WRITE = [Depends(write_intent)]


class RequestProtection:
    def __init__(self, app: ASGIApp):
        self.app = app

    async def __call__(self, scope: Scope, receive: Receive, send: Send):
        if scope["type"] != "http":
            await self.app(scope, receive, send)
            return
        request = Request(scope)
        if request.method in {"POST", "PUT", "PATCH", "DELETE"} and (
            request.headers.get("origin") not in settings.trusted_origins
            or request.headers.get("x-fitnourish-request") != "web"
        ):
            await JSONResponse(
                status_code=403,
                content={
                    "code": "CSRF_REJECTED",
                    "message": "Request origin or intent is invalid",
                },
                headers={"Cache-Control": "no-store"},
            )(scope, receive, send)
            return

        with request_clock() as clock:

            async def send_private(message):
                if message["type"] == "http.response.start":
                    message["headers"].append((b"cache-control", b"no-store"))
                    if clock.day is not None:
                        message["headers"].append(
                            (
                                b"x-fitnourish-business-date",
                                clock.day.isoformat().encode(),
                            )
                        )
                await send(message)

            await self.app(scope, receive, send_private)


app.add_middleware(RequestProtection)


@app.exception_handler(HTTPException)
async def api_error(request: Request, exc: HTTPException):
    return JSONResponse(
        status_code=exc.status_code, content={"code": exc.detail, "message": exc.detail}
    )


@app.exception_handler(RequestValidationError)
async def validation_error(request: Request, exc: RequestValidationError):
    fields: dict[str, list[str]] = {}
    errors = exc.errors()
    for error in errors:
        field = ".".join(str(part) for part in error["loc"][1:]) or "request"
        fields.setdefault(field, []).append("Invalid value")
    return JSONResponse(
        status_code=400
        if any(error["type"] == "json_invalid" for error in errors)
        else 422,
        content={
            "code": "MALFORMED_REQUEST",
            "message": "Please check the submitted fields",
            "fields": fields,
        },
    )


def get_db():
    with Session(get_engine()) as db:
        yield db


DB = Annotated[Session, Depends(get_db)]


def identity(account: Account) -> Identity:
    identify_account(account.id)
    return Identity.model_validate(
        {
            "id": account.id,
            "email": account.email_key,
            "role": account.role,
            "mustChangePassword": account.must_change_password,
        }
    )


def digest(token: str) -> str:
    return hashlib.sha256(token.encode()).hexdigest()


@app.post(
    "/api/v1/accounts",
    status_code=201,
    response_model=Identity,
    operation_id="register",
    responses=error_responses(400, 403, 409, 422),
    dependencies=WRITE,
)
def register(body: Signup, db: DB):
    account = Account(
        email_key=str(body.email).lower(),
        role=body.role,
        password_hash=passwords.hash(body.password),
    )
    db.add(account)
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(409, "EMAIL_TAKEN") from None
    return identity(account)


@app.post(
    "/api/v1/sessions",
    response_model=Identity,
    operation_id="login",
    responses={**error_responses(400, 401, 403, 422), 200: {"headers": COOKIE_HEADER}},
    dependencies=WRITE,
)
def login(body: Login, request: Request, response: Response, db: DB):
    account = db.scalar(
        select(Account)
        .where(Account.email_key == str(body.email).lower())
        .with_for_update()
    )
    if account is None or account.disabled_at is not None:
        raise HTTPException(401, "INVALID_CREDENTIALS")
    try:
        passwords.verify(account.password_hash, body.password)
    except VerificationError:
        raise HTTPException(401, "INVALID_CREDENTIALS") from None
    token = secrets.token_urlsafe(32)
    duration = (
        timedelta(days=settings.remembered_session_days)
        if body.remember
        else timedelta(hours=settings.session_hours)
    )
    db.add(
        LoginSession(
            account_id=account.id,
            token_digest=digest(token),
            expires_at=datetime.now(UTC) + duration,
            remember=body.remember,
        )
    )
    db.commit()
    response.set_cookie(
        "fn_session",
        token,
        httponly=True,
        secure=settings.secure_cookies or request.url.scheme == "https",
        samesite="lax",
        path="/api/v1",
        max_age=int(duration.total_seconds()) if body.remember else None,
    )
    return identity(account)


def cleared_session_response(request: Request) -> Response:
    response = Response(status_code=204)
    response.delete_cookie(
        "fn_session",
        path="/api/v1",
        secure=settings.secure_cookies or request.url.scheme == "https",
        httponly=True,
        samesite="lax",
    )
    return response


def current_account(db: Session, token: str | None, *, lock: bool = True) -> Account:
    session = db.scalar(
        select(LoginSession).where(LoginSession.token_digest == digest(token or ""))
    )
    if session is None:
        raise HTTPException(401, "SESSION_EXPIRED")
    account_query = select(Account).where(Account.id == session.account_id)
    if lock:
        account_query = account_query.with_for_update()
    account = db.scalar(account_query.execution_options(populate_existing=True))
    # Re-read after the account lock: concurrent password changes may revoke it.
    db.refresh(session)
    if (
        account is None
        or account.disabled_at is not None
        or session.revoked_at is not None
        or session.expires_at <= datetime.now(UTC)
    ):
        raise HTTPException(401, "SESSION_EXPIRED")
    identify_account(account.id)
    return account


@app.get(
    "/api/v1/me",
    response_model=Identity,
    operation_id="getIdentity",
    responses=error_responses(401, 403, 422),
)
def get_identity(
    db: DB, fn_session: Annotated[str | None, Security(session_cookie)] = None
):
    return identity(current_account(db, fn_session))


@app.put(
    "/api/v1/me/password",
    status_code=204,
    operation_id="changePassword",
    responses={**error_responses(400, 401, 403, 422), 204: {"headers": COOKIE_HEADER}},
    dependencies=WRITE,
)
def change_password(
    body: PasswordChange,
    request: Request,
    db: DB,
    fn_session: Annotated[str | None, Security(session_cookie)] = None,
):
    account = current_account(db, fn_session)
    try:
        passwords.verify(account.password_hash, body.currentPassword)
    except VerificationError:
        raise HTTPException(422, "INVALID_PASSWORD") from None
    if account.must_change_password and body.newPassword == body.currentPassword:
        raise HTTPException(422, "PASSWORD_UNCHANGED")
    account.password_hash = passwords.hash(body.newPassword)
    account.must_change_password = False
    db.execute(
        update(LoginSession)
        .where(LoginSession.account_id == account.id, LoginSession.revoked_at.is_(None))
        .values(revoked_at=datetime.now(UTC))
    )
    db.commit()
    return cleared_session_response(request)


@app.delete(
    "/api/v1/sessions/current",
    status_code=204,
    operation_id="logout",
    responses={**error_responses(403, 422), 204: {"headers": COOKIE_HEADER}},
    openapi_extra={"security": []},
    dependencies=WRITE,
)
def logout(
    request: Request, db: DB, fn_session: Annotated[str | None, Cookie()] = None
):
    session = db.scalar(
        select(LoginSession)
        .where(LoginSession.token_digest == digest(fn_session or ""))
        .with_for_update()
    )
    if session is not None and session.revoked_at is None:
        session.revoked_at = datetime.now(UTC)
        db.commit()
    return cleared_session_response(request)
