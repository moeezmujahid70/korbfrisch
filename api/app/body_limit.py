import re

from starlette.exceptions import HTTPException
from starlette.responses import JSONResponse
from starlette.types import ASGIApp, Receive, Scope, Send

DEFAULT_BYTES = 1024 * 1024
PHOTO_BYTES = 16 * 1024 * 1024  # a 15 MB photo plus the form around it
PHOTO_PATH = re.compile(r"/api/admin/(?:products/\d+/photo|info/certificate)")


class BodyLimit:
    """The body is read before the login is checked, so its size is limited for everyone."""

    def __init__(self, app: ASGIApp) -> None:
        self.app = app

    async def __call__(self, scope: Scope, receive: Receive, send: Send) -> None:
        if scope["type"] != "http":
            return await self.app(scope, receive, send)
        limit = PHOTO_BYTES if PHOTO_PATH.fullmatch(scope["path"]) else DEFAULT_BYTES
        length = dict(scope["headers"]).get(b"content-length", b"")
        if length.isdigit() and int(length) > limit:
            answer = JSONResponse({"detail": {"code": "too_large"}}, 413)
            return await answer(scope, receive, send)

        read = 0

        async def counting_receive():
            nonlocal read
            message = await receive()
            read += len(message.get("body", b""))
            if read > limit:
                raise HTTPException(413, {"code": "too_large"})
            return message

        await self.app(scope, counting_receive, send)
