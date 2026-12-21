import base64
import binascii
from typing import Annotated
from uuid import UUID

from fastapi import HTTPException, Query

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
