import base64
import binascii
import json
from datetime import UTC, datetime
from uuid import UUID

from fastapi import HTTPException
from sqlalchemy import func, select, tuple_

from app.messages.models import Conversation, Message


def inbox_page(db, query, limit, cursor):
    last_message = (
        select(func.max(Message.created_at))
        .where(Message.conversation_id == Conversation.id)
        .correlate(Conversation)
        .scalar_subquery()
    )
    activity = func.coalesce(last_message, Conversation.created_at)
    statement = query.add_columns(activity.label("activity_at"))
    if cursor:
        try:
            parts = json.loads(base64.b64decode(cursor, altchars=b"-_", validate=True))
            if (
                not isinstance(parts, list)
                or len(parts) != 2
                or any(not isinstance(part, str) for part in parts)
            ):
                raise ValueError
            position = (
                datetime.strptime(parts[0], "%Y%m%d%H%M%S%f").replace(tzinfo=UTC),
                UUID(hex=parts[1]),
            )
        except (ValueError, binascii.Error):
            raise HTTPException(422, "INVALID_CURSOR") from None
        statement = statement.where(tuple_(activity, Conversation.id) < position)
    rows = list(
        db.execute(
            statement.order_by(activity.desc(), Conversation.id.desc()).limit(limit + 1)
        )
    )
    next_cursor = None
    if len(rows) > limit:
        conversation, timestamp = rows[limit - 1]
        next_cursor = base64.urlsafe_b64encode(
            json.dumps(
                [
                    timestamp.astimezone(UTC).strftime("%Y%m%d%H%M%S%f"),
                    conversation.id.hex,
                ],
                separators=(",", ":"),
            ).encode()
        ).decode()
    return [row[0] for row in rows[:limit]], next_cursor
