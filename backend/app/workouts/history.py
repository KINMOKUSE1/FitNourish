import base64
import binascii
import json
from datetime import UTC, date, datetime
from uuid import UUID

from fastapi import HTTPException
from sqlalchemy import select, tuple_

from app.workouts.models import WorkoutLog


def history_page(db, student_id, limit, cursor):
    statement = select(WorkoutLog).where(
        WorkoutLog.student_id == student_id, WorkoutLog.removed_at.is_(None)
    )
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
            tuple_(WorkoutLog.performed_on, WorkoutLog.created_at, WorkoutLog.id)
            < position
        )
    rows = list(
        db.scalars(
            statement.order_by(
                WorkoutLog.performed_on.desc(),
                WorkoutLog.created_at.desc(),
                WorkoutLog.id.desc(),
            ).limit(limit + 1)
        )
    )
    next_cursor = None
    if len(rows) > limit:
        last = rows[limit - 1]
        payload = [
            last.performed_on.isoformat(),
            last.created_at.astimezone(UTC).strftime("%Y%m%d%H%M%S%f"),
            last.id.hex,
        ]
        next_cursor = base64.urlsafe_b64encode(
            json.dumps(payload, separators=(",", ":")).encode()
        ).decode()
    return rows[:limit], next_cursor
