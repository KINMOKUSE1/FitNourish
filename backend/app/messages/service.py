from fastapi import HTTPException
from sqlalchemy import func, select

from app.auth import current_account
from app.meals.models import MealLog
from app.messages.models import Conversation, FeedbackThread, Message, ReadPosition
from app.models import Account
from app.relations.models import Relationship
from app.workouts.models import WorkoutLog


def actor(db, token, *, lock=False):
    account = current_account(db, token, lock=lock)
    if account.must_change_password:
        raise HTTPException(403, "PASSWORD_CHANGE_REQUIRED")
    if account.role not in ("student", "coach"):
        raise HTTPException(403, "ROLE_FORBIDDEN")
    return account


def relation_access(db, token, identifier):
    account = actor(db, token)
    relation = db.get(Relationship, identifier)
    if relation is None or account.id not in (relation.coach_id, relation.student_id):
        raise HTTPException(404, "RESOURCE_NOT_FOUND")
    db.scalar(
        select(Account).where(Account.id == relation.student_id).with_for_update()
    )
    account = actor(db, token, lock=True)
    db.refresh(relation)
    return account, relation


def access(db, token, identifier):
    actor(db, token)
    row = db.get(Conversation, identifier)
    if row is None:
        raise HTTPException(404, "RESOURCE_NOT_FOUND")
    account, relation = relation_access(db, token, row.relationship_id)
    db.refresh(row)
    require_visible(row, account, relation)
    return row, account, relation


def require_visible(row, account, relation):
    if (
        row.feedback_thread_id is not None
        and relation.ended_at is not None
        and account.id != relation.student_id
    ):
        raise HTTPException(404, "RESOURCE_NOT_FOUND")


def message_view(row, relation):
    return {
        "id": row.id,
        "conversationId": row.conversation_id,
        "senderId": row.sender_id,
        "clientMessageId": row.client_message_id,
        "authorRole": "coach" if row.sender_id == relation.coach_id else "student",
        "seq": row.seq,
        "body": row.body,
        "createdAt": row.created_at,
    }


def record_context(db, thread_id):
    if thread_id is None:
        return {
            "kind": "private",
            "workoutLogId": None,
            "mealLogId": None,
            "recordRemoved": False,
            "recordDay": None,
            "recordLabel": None,
        }
    thread = db.get(FeedbackThread, thread_id)
    assert thread is not None
    if thread.workout_log_id is not None:
        record = db.get(WorkoutLog, thread.workout_log_id)
        assert record is not None
        day, label = record.performed_on, record.title
    else:
        record = db.get(MealLog, thread.meal_log_id)
        assert record is not None
        day, label = record.eaten_on, record.name
    removed = record.removed_at is not None
    return {
        "kind": "feedback",
        "workoutLogId": thread.workout_log_id,
        "mealLogId": thread.meal_log_id,
        "recordRemoved": removed,
        "recordDay": day,
        "recordLabel": "记录已移除" if removed else label,
    }


def view(db, row, account, relation):
    require_visible(row, account, relation)
    position = db.get(ReadPosition, (row.id, account.id))
    unread = db.scalar(
        select(func.count(Message.id)).where(
            Message.conversation_id == row.id,
            Message.seq > (position.last_seq if position else 0),
            Message.sender_id != account.id,
        )
    )
    last = db.scalar(
        select(Message)
        .where(Message.conversation_id == row.id)
        .order_by(Message.seq.desc())
        .limit(1)
    )
    return {
        "id": row.id,
        "studentId": relation.student_id,
        "relationshipId": row.relationship_id,
        **record_context(db, row.feedback_thread_id),
        "studentName": row.student_name,
        "coachName": row.coach_name,
        "writable": relation.ended_at is None,
        "unreadCount": unread,
        "lastMessage": message_view(last, relation) if last else None,
        "lastSeq": row.last_seq,
    }
