import json
import unicodedata

from fastapi import HTTPException
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError

from app.auth import current_account, digest
from app.library.models import ExerciseVersion, FoodVersion, LibraryItem
from app.pagination import page
from app.relations.models import RequestReceipt

VERSION_TYPES = {"exercise": ExerciseVersion, "food": FoodVersion}
COMMON_FIELDS = {"name": "name", "isDemo": "is_demo", "enabled": "enabled"}
CONTENT_FIELDS = {
    "exercise": {
        **COMMON_FIELDS,
        "bodyPart": "body_part",
        "equipment": "equipment",
        "measureKind": "measure_kind",
        "instructions": "instructions",
    },
    "food": {
        **COMMON_FIELDS,
        "category": "category",
        "state": "state",
        "unit": "unit",
        "energyKcal": "energy_kcal",
        "proteinG": "protein_g",
        "fatG": "fat_g",
        "carbohydrateG": "carbohydrate_g",
        "source": "source",
    },
}


def new_version(item, data):
    return VERSION_TYPES[item.kind](
        item_id=item.id,
        number=item.revision,
        **{column: data[key] for key, column in CONTENT_FIELDS[item.kind].items()},
    )


def authorize(db, token, *, admin=False):
    actor = current_account(db, token)
    if actor.must_change_password:
        raise HTTPException(403, "PASSWORD_CHANGE_REQUIRED")
    if admin and actor.role != "admin":
        raise HTTPException(403, "ROLE_FORBIDDEN")
    return actor


def normalized(value):
    return " ".join(unicodedata.normalize("NFKC", value).casefold().split())


def view(item, version):
    return {
        **{
            key: getattr(version, column)
            for key, column in CONTENT_FIELDS[item.kind].items()
        },
        "id": item.id,
        "versionId": version.id,
        "revision": version.number,
        "createdAt": version.created_at,
    }


def current_version(db, item):
    model = VERSION_TYPES[item.kind]
    return db.scalar(
        select(model).where(model.item_id == item.id, model.number == item.revision)
    )


def save(db, kind, body, item_id=None, *, actor_id=None, key=None):
    data = body.model_dump(exclude={"revision"}, mode="json")
    if len(normalized(body.name)) > 200:
        raise HTTPException(422, "LIBRARY_NAME_TOO_LONG")
    request_digest = digest(json.dumps(data, sort_keys=True))
    if key is not None and item_id is None:
        receipt = db.scalar(
            select(RequestReceipt).where(
                RequestReceipt.account_id == actor_id,
                RequestReceipt.operation == f"createLibrary:{kind}",
                RequestReceipt.key == key,
            )
        )
        if receipt:
            if receipt.request_digest != request_digest:
                raise HTTPException(409, "KEY_REUSED")
            version = db.get(VERSION_TYPES[kind], receipt.resource_id)
            return view(db.get(LibraryItem, version.item_id), version)
    if item_id is None:
        item = LibraryItem(kind=kind, revision=1, enabled=True)
        data["enabled"] = True
        db.add(item)
    else:
        item = db.scalar(
            select(LibraryItem)
            .where(LibraryItem.id == item_id, LibraryItem.kind == kind)
            .with_for_update()
        )
        if item is None:
            raise HTTPException(404, "RESOURCE_NOT_FOUND")
        if item.revision != body.revision:
            raise HTTPException(409, "REVISION_CONFLICT")
        item.revision += 1
        item.enabled = body.enabled
    item.name_key = normalized(body.name)
    item.state_key = data.get("state", "")
    try:
        db.flush()
        version = new_version(item, data)
        db.add(version)
        db.flush()
        if key is not None and item_id is None:
            db.add(
                RequestReceipt(
                    account_id=actor_id,
                    operation=f"createLibrary:{kind}",
                    key=key,
                    request_digest=request_digest,
                    resource_id=version.id,
                )
            )
        db.commit()
    except IntegrityError as exc:
        db.rollback()
        if getattr(exc.orig, "sqlstate", None) == "23505":
            raise HTTPException(409, "LIBRARY_DUPLICATE") from None
        raise
    return view(item, version)


def listing(db, kind, limit, cursor, search, filters, *, admin=False):
    model = VERSION_TYPES[kind]
    statement = (
        select(LibraryItem)
        .join(
            model,
            (model.item_id == LibraryItem.id) & (model.number == LibraryItem.revision),
        )
        .where(LibraryItem.kind == kind)
    )
    if not admin:
        statement = statement.where(LibraryItem.enabled.is_(True))
    if search:
        statement = statement.where(
            LibraryItem.name_key.contains(normalized(search), autoescape=True)
        )
    for key, value in filters.items():
        if value:
            statement = statement.where(
                getattr(model, CONTENT_FIELDS[kind][key]) == value
            )
    items, cursor = page(db, statement, LibraryItem, limit, cursor)
    return {
        "items": [view(item, current_version(db, item)) for item in items],
        "nextCursor": cursor,
    }


def versions(db, kind, item_id, limit, cursor):
    model = VERSION_TYPES[kind]
    item = db.scalar(
        select(LibraryItem).where(LibraryItem.id == item_id, LibraryItem.kind == kind)
    )
    if item is None:
        raise HTTPException(404, "RESOURCE_NOT_FOUND")
    rows, cursor = page(
        db,
        select(model).where(model.item_id == item.id),
        model,
        limit,
        cursor,
    )
    return {"items": [view(item, row) for row in rows], "nextCursor": cursor}
