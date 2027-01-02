"""Idempotent mutations; caller owns the account lock and transaction."""

import json
from dataclasses import dataclass
from typing import Annotated
from uuid import UUID

from fastapi import Header, HTTPException
from sqlalchemy import select

from app.auth import digest
from app.relations.models import RequestReceipt

OptionalKey = Annotated[
    str | None, Header(alias="Idempotency-Key", min_length=1, max_length=200)
]
RequiredKey = Annotated[
    str, Header(alias="Idempotency-Key", min_length=1, max_length=200)
]


@dataclass(frozen=True)
class Intent:
    account_id: UUID
    operation: str
    key: str | None
    fingerprint: str

    @classmethod
    def from_payload(cls, account_id, operation, key, payload):
        return cls(
            account_id, operation, key, digest(json.dumps(payload, sort_keys=True))
        )

    def recall(self, db):
        if self.key is None:
            return None
        row = db.scalar(
            select(RequestReceipt).where(
                RequestReceipt.account_id == self.account_id,
                RequestReceipt.operation == self.operation,
                RequestReceipt.key == self.key,
            )
        )
        if row is not None and row.request_digest != self.fingerprint:
            raise HTTPException(409, "KEY_REUSED")
        return row.resource_id if row is not None else None

    def record(self, db, resource_id):
        if self.key is not None:
            db.add(
                RequestReceipt(
                    account_id=self.account_id,
                    operation=self.operation,
                    key=self.key,
                    request_digest=self.fingerprint,
                    resource_id=resource_id,
                )
            )
