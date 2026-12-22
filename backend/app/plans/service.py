from fastapi import HTTPException
from sqlalchemy import select

from app.library.models import ExerciseVersion, FoodVersion, LibraryItem
from app.library.service import view as resource_view
from app.plans.delivery_models import PlanVersion
from app.plans.models import PlanDraft, WorkoutTemplate
from app.student_access import coached_student, require_role


def resource_warnings(db, exercises, kind="exercise"):
    version_key = "exerciseVersionId" if kind == "exercise" else "foodVersionId"
    model = ExerciseVersion if kind == "exercise" else FoodVersion
    identifiers = {e.get(version_key) for e in exercises if e.get(version_key)}
    rows = db.execute(
        select(model, LibraryItem)
        .join(LibraryItem, model.item_id == LibraryItem.id)
        .where(model.id.in_(identifiers))
    )
    found = {str(version.id): (version, item) for version, item in rows}
    warnings = []
    for identifier in sorted(identifiers):
        pair = found.get(str(identifier))
        code = (
            "RESOURCE_MISSING"
            if pair is None
            else "DISABLED_RESOURCE"
            if not pair[1].enabled
            else "RESOURCE_CHANGED"
            if pair[0].number != pair[1].revision
            else None
        )
        if code:
            warnings.append({"versionId": identifier, "code": code})
    return warnings


def resource_references(db, exercises, kind="exercise"):
    version_key = "exerciseVersionId" if kind == "exercise" else "foodVersionId"
    model = ExerciseVersion if kind == "exercise" else FoodVersion
    identifiers = {e.get(version_key) for e in exercises if e.get(version_key)}
    rows = db.execute(
        select(model, LibraryItem)
        .join(LibraryItem, model.item_id == LibraryItem.id)
        .where(model.id.in_(identifiers))
    )
    return [resource_view(item, version) for version, item in rows]


def view(row, db):
    kind = "exercise" if row.kind == "training" else "food"
    entries = (
        [e for session in row.content["sessions"] for e in session["exercises"]]
        if row.kind == "training"
        else [
            item
            for day in row.content["days"]
            for meal in day["meals"]
            for item in meal["items"]
        ]
    )
    return {
        "id": row.id,
        "origin": row.origin,
        "publishedVersionId": db.scalar(
            select(PlanVersion.id).where(PlanVersion.draft_id == row.id)
        ),
        "studentId": row.student_id,
        "relationshipId": row.relationship_id,
        "kind": row.kind,
        "name": row.name,
        "revision": row.revision,
        "startsOn": row.starts_on,
        "endsOn": row.ends_on,
        "content": row.content,
        "createdAt": row.created_at,
        (
            "exerciseReferences" if row.kind == "training" else "foodReferences"
        ): resource_references(db, entries, kind),
        "resourceWarnings": resource_warnings(db, entries, kind),
    }


def template_access(db, token, identifier):
    coach = require_role(db, token, "coach")
    row = db.scalar(
        select(WorkoutTemplate).where(
            WorkoutTemplate.id == identifier,
            WorkoutTemplate.coach_id == coach.id,
            WorkoutTemplate.discarded_at.is_(None),
        )
    )
    if row is None:
        raise HTTPException(404, "RESOURCE_NOT_FOUND")
    return row


def template_view(row, db):
    return {
        "id": row.id,
        "name": row.name,
        "content": row.content,
        "revision": row.revision,
        "createdAt": row.created_at,
        "exerciseReferences": resource_references(db, row.content["exercises"]),
        "resourceWarnings": resource_warnings(db, row.content["exercises"]),
    }


def access(db, token, identifier):
    actor = require_role(db, token, "coach", lock=False)
    row = db.scalar(
        select(PlanDraft).where(
            PlanDraft.id == identifier,
            PlanDraft.author_id == actor.id,
            PlanDraft.discarded_at.is_(None),
        )
    )
    if row is None:
        raise HTTPException(404, "RESOURCE_NOT_FOUND")
    coached_student(db, token, row.student_id, row.relationship_id)
    db.refresh(row)
    if row.discarded_at is not None:
        raise HTTPException(404, "RESOURCE_NOT_FOUND")
    return row


def require_editable(db, row):
    if (
        db.scalar(select(PlanVersion.id).where(PlanVersion.draft_id == row.id))
        is not None
    ):
        raise HTTPException(409, "DRAFT_DELIVERED")


def review_draft(db, author_id, origin_key):
    row = db.scalar(
        select(PlanDraft).where(
            PlanDraft.author_id == author_id, PlanDraft.origin.contains(origin_key)
        )
    )
    if row is not None and row.discarded_at is not None:
        raise HTTPException(409, "RESOURCE_ARCHIVED")
    return row


def new_review_draft(db, relation, kind, origin):
    """Create an empty private draft; the caller owns the student lock and commit."""
    row = PlanDraft(
        student_id=relation.student_id,
        author_id=relation.coach_id,
        relationship_id=relation.id,
        kind=kind,
        name="阶段复盘调整（待审核）",
        origin=origin,
        content={"sessions": []} if kind == "training" else {"days": []},
    )
    db.add(row)
    db.flush()
    return row
