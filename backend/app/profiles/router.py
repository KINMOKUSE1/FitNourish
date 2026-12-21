import json
from datetime import UTC, datetime
from decimal import Decimal
from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Header, HTTPException, Security
from sqlalchemy import select

from app.auth import DB, WRITE, current_account, digest, error_responses, session_cookie
from app.models import Account
from app.profiles.models import (
    CoachNote,
    Measurement,
    ProfileSuggestion,
    StudentProfile,
)
from app.profiles.preparation import preparation
from app.profiles.schemas import (
    NotePatch,
    NoteView,
    ProfilePatch,
    ProfileView,
    SuggestionCreate,
    SuggestionPage,
    SuggestionView,
)
from app.relations.models import (
    CoachProfile,
    Notification,
    Relationship,
    RequestReceipt,
)
from app.relations.router import Cursor, Limit, page

router = APIRouter(prefix="/api/v1", responses=error_responses(401, 403, 404, 409, 422))
Token = Annotated[str | None, Security(session_cookie)]
MEASURES = {
    "weightKg": "weight_kg",
    "bodyFatPercent": "body_fat_percent",
    "waistCm": "waist_cm",
    "hipCm": "hip_cm",
    "chestCm": "chest_cm",
}
BASIC_COLUMNS = {
    "displayName": "display_name",
    "birthDate": "birth_date",
    "sex": "sex",
    "heightCm": "height_cm",
}
GOAL_COLUMNS = {
    "primaryGoal": "primary_goal",
    "targetWeightKg": "target_weight_kg",
    "deadline": "goal_deadline",
    "otherGoals": "other_goals",
}


def profile_actor(db, token, role="student", *, lock=True):
    account = current_account(db, token, lock=lock)
    if account.must_change_password:
        raise HTTPException(403, "PASSWORD_CHANGE_REQUIRED")
    if account.role != role:
        raise HTTPException(403, "ROLE_FORBIDDEN")
    return account


def coached_student(db, token, student_id, expected=None):
    profile_actor(db, token, "coach", lock=False)
    student = db.scalar(
        select(Account)
        .where(Account.id == student_id, Account.role == "student")
        .with_for_update()
    )
    if student is None:
        raise HTTPException(404, "RESOURCE_NOT_FOUND")
    coach = profile_actor(db, token, "coach")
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


def latest_measurements(db, student_id):
    rows = db.scalars(
        select(Measurement)
        .where(Measurement.student_id == student_id)
        .order_by(
            Measurement.measured_at.desc(),
            Measurement.created_at.desc(),
            Measurement.id.desc(),
        )
    )
    latest = {}
    for row in rows:
        latest.setdefault(row.metric, row)
    return latest


def profile_view(db, student_id):
    profile = db.get(StudentProfile, student_id)
    latest = latest_measurements(db, student_id)
    basic = {
        key: getattr(profile, column) if profile else None
        for key, column in BASIC_COLUMNS.items()
    }
    basic.update(
        {
            key: latest[metric].value if metric in latest else None
            for key, metric in MEASURES.items()
        }
    )
    data = {
        "studentId": student_id,
        "revision": profile.revision if profile else 0,
        "resumeStep": profile.resume_step if profile else "basic",
        "basic": basic,
        "goal": {
            key: getattr(profile, column) if profile else None
            for key, column in GOAL_COLUMNS.items()
        },
        "training": profile.training if profile else {},
        "diet": profile.diet if profile else {},
        "health": profile.limitations if profile else {},
        "latestMeasurements": {
            metric: {
                "id": row.id,
                "value": row.value,
                "measuredAt": row.measured_at,
            }
            for metric, row in latest.items()
        },
    }
    return ProfileView.model_validate({**data, **preparation(data)})


@router.get("/me/profile", response_model=ProfileView, operation_id="getMyProfile")
def get_profile(db: DB, token: Token = None):
    account = profile_actor(db, token)
    return profile_view(db, account.id)


@router.patch(
    "/me/profile",
    response_model=ProfileView,
    operation_id="updateMyProfile",
    dependencies=WRITE,
)
def patch_profile(body: ProfilePatch, db: DB, token: Token = None):
    account = profile_actor(db, token)
    profile = db.get(StudentProfile, account.id)
    if body.revision != (profile.revision if profile else 0):
        raise HTTPException(409, "REVISION_CONFLICT")
    if profile is None:
        profile = StudentProfile(
            student_id=account.id, training={}, diet={}, limitations={}, revision=0
        )
        db.add(profile)
    for group, columns in ((body.basic, BASIC_COLUMNS), (body.goal, GOAL_COLUMNS)):
        if group is not None:
            for key, value in group.model_dump(exclude_unset=True).items():
                if key in columns:
                    setattr(profile, columns[key], value)
    for group, column in (
        (body.training, "training"),
        (body.diet, "diet"),
        (body.health, "limitations"),
    ):
        if group is not None:
            setattr(
                profile,
                column,
                {**getattr(profile, column), **group.model_dump(exclude_unset=True)},
            )
    if body.resumeStep is not None:
        profile.resume_step = body.resumeStep
    if profile.limitations.get("status") != "known":
        profile.limitations = {**profile.limitations, "details": None}
    if profile.diet.get("allergies") != "known":
        profile.diet = {**profile.diet, "allergyDetails": None}
    profile.revision += 1
    profile.updated_at = datetime.now(UTC)
    if body.basic is not None:
        latest = latest_measurements(db, account.id)
        for key, value in body.basic.model_dump(exclude_unset=True).items():
            if key in MEASURES and value is not None:
                metric = MEASURES[key]
                amount = Decimal(str(value)).quantize(Decimal("0.01"))
                if metric not in latest or latest[metric].value != amount:
                    db.add(
                        Measurement(
                            student_id=account.id,
                            metric=metric,
                            value=amount,
                            measured_at=datetime.now(UTC),
                        )
                    )
    db.commit()
    return profile_view(db, account.id)


@router.get(
    "/students/{studentId}/profile",
    response_model=ProfileView,
    operation_id="getStudentProfile",
)
def coach_profile(
    studentId: UUID, db: DB, token: Token = None, relationshipId: UUID | None = None
):
    relation = coached_student(db, token, studentId, relationshipId)
    return profile_view(db, studentId).model_copy(
        update={"relationshipId": relation.id}
    )


def private_relation(db, token, relationship_id):
    coach = profile_actor(db, token, "coach")
    relation = db.scalar(
        select(Relationship).where(
            Relationship.id == relationship_id, Relationship.coach_id == coach.id
        )
    )
    if relation is None:
        raise HTTPException(404, "RESOURCE_NOT_FOUND")
    return relation


def note_view(note, relationship_id):
    return {
        "relationshipId": relationship_id,
        "revision": note.revision if note else 0,
        "body": note.body if note else "",
    }


@router.get(
    "/relationships/{relationshipId}/private-note",
    response_model=NoteView,
    operation_id="getPrivateNote",
)
def get_note(relationshipId: UUID, db: DB, token: Token = None):
    relation = private_relation(db, token, relationshipId)
    return note_view(db.get(CoachNote, relation.id), relation.id)


@router.put(
    "/relationships/{relationshipId}/private-note",
    response_model=NoteView,
    operation_id="updatePrivateNote",
    dependencies=WRITE,
)
def put_note(relationshipId: UUID, body: NotePatch, db: DB, token: Token = None):
    relation = private_relation(db, token, relationshipId)
    note = db.get(CoachNote, relationshipId)
    if body.revision != (note.revision if note else 0):
        raise HTTPException(409, "REVISION_CONFLICT")
    if note is None:
        note = CoachNote(
            relationship_id=relationshipId, author_id=relation.coach_id, revision=0
        )
        db.add(note)
    note.body = body.body
    note.revision += 1
    note.updated_at = datetime.now(UTC)
    db.commit()
    return note_view(note, relationshipId)


def suggestion_view(db, row):
    relation = db.get(Relationship, row.relationship_id)
    profile = db.get(CoachProfile, relation.coach_id)
    return {
        "id": row.id,
        "relationshipId": relation.id,
        "body": row.body,
        "step": row.step,
        "createdAt": row.created_at,
        "coachDisplayName": profile.display_name if profile else "教练",
        "relationshipEnded": relation.ended_at is not None,
    }


@router.post(
    "/students/{studentId}/profile-suggestions",
    status_code=201,
    response_model=SuggestionView,
    operation_id="suggestProfileChanges",
    dependencies=WRITE,
)
def suggest_profile(
    studentId: UUID,
    body: SuggestionCreate,
    db: DB,
    key: Annotated[str, Header(alias="Idempotency-Key", min_length=1, max_length=200)],
    token: Token = None,
):
    relation = coached_student(db, token, studentId, body.expectedRelationshipId)
    request_digest = digest(
        json.dumps(
            {
                "studentId": str(studentId),
                "relationshipId": str(relation.id),
                **body.model_dump(mode="json"),
            },
            sort_keys=True,
        )
    )
    receipt = db.scalar(
        select(RequestReceipt).where(
            RequestReceipt.account_id == relation.coach_id,
            RequestReceipt.operation == "profileSuggestion",
            RequestReceipt.key == key,
        )
    )
    if receipt is not None:
        if receipt.request_digest != request_digest:
            raise HTTPException(409, "KEY_REUSED")
        return suggestion_view(db, db.get(ProfileSuggestion, receipt.resource_id))
    suggestion = ProfileSuggestion(
        relationship_id=relation.id, body=body.body, step=body.step
    )
    db.add(suggestion)
    db.flush()
    db.add(
        RequestReceipt(
            account_id=relation.coach_id,
            operation="profileSuggestion",
            key=key,
            request_digest=request_digest,
            resource_id=suggestion.id,
        )
    )
    db.add(
        Notification(
            recipient_id=studentId,
            relationship_id=relation.id,
            event_type="profile_suggestion",
        )
    )
    db.commit()
    return suggestion_view(db, suggestion)


@router.get(
    "/me/profile-suggestions",
    response_model=SuggestionPage,
    operation_id="getMyProfileSuggestions",
)
def my_suggestions(
    db: DB, token: Token = None, limit: Limit = 20, cursor: Cursor = None
):
    student = profile_actor(db, token)
    rows, next_cursor = page(
        db,
        select(ProfileSuggestion)
        .join(Relationship)
        .where(Relationship.student_id == student.id),
        ProfileSuggestion,
        limit,
        cursor,
    )
    return {
        "items": [suggestion_view(db, row) for row in rows],
        "nextCursor": next_cursor,
    }


@router.get(
    "/students/{studentId}/profile-suggestions",
    response_model=SuggestionPage,
    operation_id="getStudentProfileSuggestions",
)
def student_suggestions(
    studentId: UUID,
    db: DB,
    token: Token = None,
    limit: Limit = 20,
    cursor: Cursor = None,
    relationshipId: UUID | None = None,
):
    relation = coached_student(db, token, studentId, relationshipId)
    rows, next_cursor = page(
        db,
        select(ProfileSuggestion).where(
            ProfileSuggestion.relationship_id == relation.id
        ),
        ProfileSuggestion,
        limit,
        cursor,
    )
    return {
        "items": [suggestion_view(db, row) for row in rows],
        "nextCursor": next_cursor,
    }
