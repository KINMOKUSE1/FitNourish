from typing import Literal

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel
from sqlalchemy import text
from sqlalchemy.exc import SQLAlchemyError

from app.auth import DB, error_responses

router = APIRouter()


class Health(BaseModel):
    status: Literal["ok"]


@router.get(
    "/api/v1/health",
    response_model=Health,
    operation_id="getHealth",
    responses=error_responses(503),
)
def health(db: DB):
    try:
        db.execute(text("SELECT 1"))
    except SQLAlchemyError:
        raise HTTPException(503, "SERVICE_UNAVAILABLE") from None
    return {"status": "ok"}
