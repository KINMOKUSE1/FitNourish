from typing import Annotated, Literal
from uuid import UUID

from fastapi import APIRouter, HTTPException, Query, Security
from sqlalchemy import or_, select

from app.auth import DB, WRITE, error_responses, session_cookie
from app.meals.models import MealLog
from app.messages.inbox import inbox_page
from app.messages.models import Conversation, FeedbackThread, Message, ReadPosition
from app.messages.schemas import (
    ConversationCreate,
    ConversationPage,
    ConversationView,
    MessageInput,
    MessagePage,
    MessageView,
    ReadInput,
)
from app.messages.service import access, actor, message_view, relation_access, view
from app.pagination import Cursor, Limit
from app.profiles.models import StudentProfile
from app.relations.models import CoachProfile, Relationship
from app.workouts.models import WorkoutLog

router = APIRouter(prefix="/api/v1", responses=error_responses(401, 403, 404, 409, 422))
Token = Annotated[str | None, Security(session_cookie)]


@router.post(
    "/conversations",
    response_model=ConversationView,
    status_code=201,
    operation_id="openConversation",
    dependencies=WRITE,
)
def create(body: ConversationCreate, db: DB, token: Token = None):
    actor(db, token)
    source = None
    if body.workoutLogId or body.mealLogId:
        source = (
            db.get(WorkoutLog, body.workoutLogId)
            if body.workoutLogId
            else db.get(MealLog, body.mealLogId)
        )
        if source is None or source.relationship_id is None:
            raise HTTPException(404, "RESOURCE_NOT_FOUND")
        if body.relationshipId and body.relationshipId != source.relationship_id:
            raise HTTPException(404, "RESOURCE_NOT_FOUND")
    account, relation = relation_access(
        db, token, source.relationship_id if source else body.relationshipId
    )
    if source is not None:
        db.refresh(source)
    thread = None
    if source:
        if relation.ended_at is not None and account.id != relation.student_id:
            raise HTTPException(404, "RESOURCE_NOT_FOUND")
        thread = db.scalar(
            select(FeedbackThread).where(
                FeedbackThread.workout_log_id == source.id
                if body.workoutLogId
                else FeedbackThread.meal_log_id == source.id
            )
        )
    row = db.scalar(
        select(Conversation).where(
            Conversation.relationship_id == relation.id,
            Conversation.feedback_thread_id == thread.id
            if thread
            else Conversation.feedback_thread_id.is_(None),
        )
    )
    if source and thread is None:
        row = None
    if row is not None:
        return view(db, row, account, relation)
    if relation.ended_at is not None:
        raise HTTPException(409, "RELATIONSHIP_ENDED")
    if source and source.removed_at is not None:
        raise HTTPException(404, "RESOURCE_NOT_FOUND")
    if source and thread is None:
        thread = FeedbackThread(
            relationship_id=relation.id,
            workout_log_id=source.id if body.workoutLogId else None,
            meal_log_id=source.id if body.mealLogId else None,
        )
        db.add(thread)
        db.flush()
    student = db.get(StudentProfile, relation.student_id)
    coach = db.get(CoachProfile, relation.coach_id)
    row = Conversation(
        relationship_id=relation.id,
        feedback_thread_id=thread.id if thread else None,
        student_name=student.display_name
        if student and student.display_name
        else "学员",
        coach_name=coach.display_name if coach else "教练",
    )
    db.add(row)
    db.commit()
    return view(db, row, account, relation)


@router.get(
    "/conversations", response_model=ConversationPage, operation_id="listConversations"
)
def listing(
    db: DB,
    token: Token = None,
    limit: Limit = 20,
    cursor: Cursor = None,
    kind: Literal["private", "feedback"] | None = None,
):
    account = actor(db, token)
    query = (
        select(Conversation)
        .join(Relationship, Conversation.relationship_id == Relationship.id)
        .where(
            or_(
                Relationship.coach_id == account.id,
                Relationship.student_id == account.id,
            )
        )
        .where(
            or_(
                Conversation.feedback_thread_id.is_(None),
                Relationship.ended_at.is_(None),
                Relationship.student_id == account.id,
            )
        )
    )
    if kind == "private":
        query = query.where(Conversation.feedback_thread_id.is_(None))
    elif kind == "feedback":
        query = query.where(Conversation.feedback_thread_id.is_not(None))
    rows, cursor = inbox_page(db, query, limit, cursor)
    return {
        "items": [
            view(db, row, account, db.get(Relationship, row.relationship_id))
            for row in rows
        ],
        "nextCursor": cursor,
    }


@router.get(
    "/conversations/{conversationId}",
    response_model=ConversationView,
    operation_id="getConversation",
)
def detail(conversationId: UUID, db: DB, token: Token = None):
    row, account, relation = access(db, token, conversationId)
    return view(db, row, account, relation)


@router.get(
    "/conversations/{conversationId}/messages",
    response_model=MessagePage,
    operation_id="listMessages",
)
def messages(
    conversationId: UUID,
    db: DB,
    token: Token = None,
    afterSeq: Annotated[int, Query(ge=0)] = 0,
    limit: Limit = 50,
):
    row, account, relation = access(db, token, conversationId)
    rows = list(
        db.scalars(
            select(Message)
            .where(Message.conversation_id == row.id, Message.seq > afterSeq)
            .order_by(Message.seq)
            .limit(limit + 1)
        )
    )
    return {
        "conversation": view(db, row, account, relation),
        "items": [message_view(item, relation) for item in rows[:limit]],
        "nextAfterSeq": rows[min(limit, len(rows)) - 1].seq if rows else afterSeq,
        "hasMore": len(rows) > limit,
    }


@router.post(
    "/conversations/{conversationId}/messages",
    response_model=MessageView,
    status_code=201,
    operation_id="sendMessage",
    dependencies=WRITE,
)
def send(conversationId: UUID, body: MessageInput, db: DB, token: Token = None):
    row, account, relation = access(db, token, conversationId)
    if relation.ended_at is not None:
        raise HTTPException(409, "RELATIONSHIP_ENDED")
    previous = db.scalar(
        select(Message).where(
            Message.sender_id == account.id,
            Message.client_message_id == body.clientMessageId,
        )
    )
    if previous is not None:
        if previous.conversation_id != row.id or previous.body != body.body:
            raise HTTPException(409, "KEY_REUSED")
        return message_view(previous, relation)
    row.last_seq += 1
    message = Message(
        conversation_id=row.id,
        sender_id=account.id,
        client_message_id=body.clientMessageId,
        seq=row.last_seq,
        body=body.body,
    )
    db.add(message)
    db.commit()
    return message_view(message, relation)


@router.put(
    "/conversations/{conversationId}/read",
    status_code=204,
    operation_id="readConversation",
    dependencies=WRITE,
)
def read(conversationId: UUID, body: ReadInput, db: DB, token: Token = None):
    row, account, _ = access(db, token, conversationId)
    if body.lastSeq > row.last_seq:
        raise HTTPException(422, "INVALID_READ_POSITION")
    position = db.get(ReadPosition, (row.id, account.id))
    if position is None:
        db.add(
            ReadPosition(
                conversation_id=row.id, reader_id=account.id, last_seq=body.lastSeq
            )
        )
    else:
        position.last_seq = max(position.last_seq, body.lastSeq)
    db.commit()
