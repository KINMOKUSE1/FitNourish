import base64
import binascii
import json
from datetime import UTC, date, datetime
from typing import Annotated
from uuid import UUID

from fastapi import HTTPException, Query
from sqlalchemy import tuple_

Limit = Annotated[int, Query(ge=1, le=100)]
Cursor = Annotated[str | None, Query(max_length=100)]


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


def dated_page(db, statement, model, day_column, limit, cursor):
    if cursor:
        try:
            parts = json.loads(base64.b64decode(cursor, altchars=b"-_", validate=True))
            if (
                not isinstance(parts, list)
                or len(parts) != 3
                or any(not isinstance(part, str) for part in parts)
            ):
                raise ValueError
            position = (
                date.fromisoformat(parts[0]),
                datetime.strptime(parts[1], "%Y%m%d%H%M%S%f").replace(tzinfo=UTC),
                UUID(hex=parts[2]),
            )
        except (ValueError, binascii.Error):
            raise HTTPException(422, "INVALID_CURSOR") from None
        statement = statement.where(
            tuple_(day_column, model.created_at, model.id) < position
        )
    rows = list(
        db.scalars(
            statement.order_by(
                day_column.desc(), model.created_at.desc(), model.id.desc()
            ).limit(limit + 1)
        )
    )
    next_cursor = None
    if len(rows) > limit:
        last = rows[limit - 1]
        payload = [
            getattr(last, day_column.key).isoformat(),
            last.created_at.astimezone(UTC).strftime("%Y%m%d%H%M%S%f"),
            last.id.hex,
        ]
        next_cursor = base64.urlsafe_b64encode(
            json.dumps(payload, separators=(",", ":")).encode()
        ).decode()
    return rows[:limit], next_cursor
