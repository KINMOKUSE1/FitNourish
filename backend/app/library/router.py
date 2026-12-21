from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Header, Query, Security

from app.auth import DB, WRITE, error_responses, session_cookie
from app.library import service
from app.library.schemas import (
    ExerciseEdit,
    ExerciseFields,
    ExercisePage,
    ExerciseView,
    FoodEdit,
    FoodFields,
    FoodPage,
    FoodView,
)
from app.pagination import Cursor, Limit

router = APIRouter(prefix="/api/v1", responses=error_responses(401, 403, 404, 409, 422))
Token = Annotated[str | None, Security(session_cookie)]
Search = Annotated[str, Query(max_length=200)]


@router.post(
    "/admin/library/exercises",
    response_model=ExerciseView,
    status_code=201,
    operation_id="createExercise",
    dependencies=WRITE,
)
def create_exercise(
    body: ExerciseFields,
    db: DB,
    token: Token = None,
    key: Annotated[
        str | None, Header(alias="Idempotency-Key", min_length=1, max_length=200)
    ] = None,
):
    actor = service.authorize(db, token, admin=True)
    return service.save(db, "exercise", body, actor_id=actor.id, key=key)


@router.put(
    "/admin/library/exercises/{exerciseId}",
    response_model=ExerciseView,
    operation_id="editExercise",
    dependencies=WRITE,
)
def edit_exercise(exerciseId: UUID, body: ExerciseEdit, db: DB, token: Token = None):
    service.authorize(db, token, admin=True)
    return service.save(db, "exercise", body, exerciseId)


@router.get(
    "/library/exercises", response_model=ExercisePage, operation_id="selectExercises"
)
def select_exercises(
    db: DB,
    token: Token = None,
    search: Search = "",
    bodyPart: Search = "",
    equipment: Search = "",
    limit: Limit = 30,
    cursor: Cursor = None,
):
    service.authorize(db, token)
    return service.listing(
        db,
        "exercise",
        limit,
        cursor,
        search,
        {"bodyPart": bodyPart, "equipment": equipment},
    )


@router.get(
    "/admin/library/exercises",
    response_model=ExercisePage,
    operation_id="manageExercises",
)
def manage_exercises(
    db: DB,
    token: Token = None,
    search: Search = "",
    bodyPart: Search = "",
    equipment: Search = "",
    limit: Limit = 30,
    cursor: Cursor = None,
):
    service.authorize(db, token, admin=True)
    return service.listing(
        db,
        "exercise",
        limit,
        cursor,
        search,
        {"bodyPart": bodyPart, "equipment": equipment},
        admin=True,
    )


@router.get(
    "/library/exercises/{exerciseId}/versions",
    response_model=ExercisePage,
    operation_id="exerciseVersions",
)
def exercise_versions(
    exerciseId: UUID,
    db: DB,
    token: Token = None,
    limit: Limit = 30,
    cursor: Cursor = None,
):
    service.authorize(db, token)
    return service.versions(db, "exercise", exerciseId, limit, cursor)


@router.post(
    "/admin/library/foods",
    response_model=FoodView,
    status_code=201,
    operation_id="createFood",
    dependencies=WRITE,
)
def create_food(
    body: FoodFields,
    db: DB,
    token: Token = None,
    key: Annotated[
        str | None, Header(alias="Idempotency-Key", min_length=1, max_length=200)
    ] = None,
):
    actor = service.authorize(db, token, admin=True)
    return service.save(db, "food", body, actor_id=actor.id, key=key)


@router.put(
    "/admin/library/foods/{foodId}",
    response_model=FoodView,
    operation_id="editFood",
    dependencies=WRITE,
)
def edit_food(foodId: UUID, body: FoodEdit, db: DB, token: Token = None):
    service.authorize(db, token, admin=True)
    return service.save(db, "food", body, foodId)


@router.get("/library/foods", response_model=FoodPage, operation_id="selectFoods")
def select_foods(
    db: DB,
    token: Token = None,
    search: Search = "",
    category: Search = "",
    state: Search = "",
    limit: Limit = 30,
    cursor: Cursor = None,
):
    service.authorize(db, token)
    return service.listing(
        db, "food", limit, cursor, search, {"category": category, "state": state}
    )


@router.get("/admin/library/foods", response_model=FoodPage, operation_id="manageFoods")
def manage_foods(
    db: DB,
    token: Token = None,
    search: Search = "",
    category: Search = "",
    state: Search = "",
    limit: Limit = 30,
    cursor: Cursor = None,
):
    service.authorize(db, token, admin=True)
    return service.listing(
        db,
        "food",
        limit,
        cursor,
        search,
        {"category": category, "state": state},
        admin=True,
    )


@router.get(
    "/library/foods/{foodId}/versions",
    response_model=FoodPage,
    operation_id="foodVersions",
)
def food_versions(
    foodId: UUID, db: DB, token: Token = None, limit: Limit = 30, cursor: Cursor = None
):
    service.authorize(db, token)
    return service.versions(db, "food", foodId, limit, cursor)
