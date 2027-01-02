"""Bound multipart input while streaming, before a decoder or temp file consumes it."""

from fastapi import HTTPException
from starlette.responses import JSONResponse
from starlette.types import ASGIApp, Receive, Scope, Send

from app.photos.storage import MAX_BYTES


class UploadLimit:
    def __init__(self, app: ASGIApp):
        self.app = app

    async def __call__(self, scope: Scope, receive: Receive, send: Send):
        if scope["type"] != "http" or not (
            (scope["method"] == "POST" and scope["path"].endswith("/photos"))
            or (scope["method"] == "PUT" and scope["path"] == "/api/v1/me/avatar")
        ):
            return await self.app(scope, receive, send)
        total = 0
        limit = MAX_BYTES + 64 * 1024
        headers = dict(scope["headers"])
        length = headers.get(b"content-length", b"0")
        if length.isdigit() and int(length) > limit:
            return await JSONResponse(
                {"code": "IMAGE_TOO_LARGE", "message": "IMAGE_TOO_LARGE"},
                status_code=413,
                headers={"Cache-Control": "no-store"},
            )(scope, receive, send)

        async def bounded_receive():
            nonlocal total
            message = await receive()
            if message["type"] == "http.request":
                total += len(message.get("body", b""))
                if total > limit:
                    raise HTTPException(413, "IMAGE_TOO_LARGE")
            return message

        await self.app(scope, bounded_receive, send)
