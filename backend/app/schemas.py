from typing import Annotated, Literal
from uuid import UUID

from pydantic import BaseModel, ConfigDict, EmailStr, Field

Password = Annotated[
    str, Field(min_length=1, max_length=1024, json_schema_extra={"writeOnly": True})
]


class Signup(BaseModel):
    model_config = ConfigDict(extra="forbid")
    email: EmailStr
    password: Password
    role: Literal["coach", "student"]


class Login(BaseModel):
    model_config = ConfigDict(extra="forbid")
    email: EmailStr
    password: Password
    remember: Annotated[bool, Field(strict=True)]


class Identity(BaseModel):
    id: UUID
    role: Literal["coach", "student", "admin"]
    email: EmailStr
    mustChangePassword: bool


class PasswordChange(BaseModel):
    model_config = ConfigDict(extra="forbid")
    currentPassword: Password
    newPassword: Password


class ApiError(BaseModel):
    model_config = ConfigDict(extra="forbid")
    code: str
    message: str
    fields: dict[str, list[str]] | None = None
