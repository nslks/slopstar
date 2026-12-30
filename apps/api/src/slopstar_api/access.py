"""Accept requests from the local browser page only."""

from urllib.parse import urlsplit

from starlette.datastructures import Headers, MutableHeaders
from starlette.responses import JSONResponse
from starlette.types import ASGIApp, Message, Receive, Scope, Send

LOCAL_HOSTS = {"localhost", "127.0.0.1", "::1"}
SAFE_METHODS = {"GET", "HEAD", "OPTIONS"}


def _host_name(value: str) -> str | None:
    try:
        return urlsplit(f"//{value}").hostname
    except ValueError:
        return None


class LocalAccess:
    """Reject foreign host names, which stops DNS rebinding, and changes by other websites."""

    def __init__(self, app: ASGIApp) -> None:
        self._app = app

    async def __call__(self, scope: Scope, receive: Receive, send: Send) -> None:
        if scope["type"] != "http":
            await self._app(scope, receive, send)
            return
        headers = Headers(scope=scope)
        host = headers.get("host", "")
        if _host_name(host) not in LOCAL_HOSTS:
            await JSONResponse({"detail": "invalid_host"}, 400)(scope, receive, send)
            return
        if scope["method"] not in SAFE_METHODS and self._is_foreign(headers, host):
            await JSONResponse({"detail": "foreign_origin"}, 403)(scope, receive, send)
            return

        async def protect(message: Message) -> None:
            if message["type"] == "http.response.start":
                response = MutableHeaders(scope=message)
                # Other websites may neither embed the page nor read songs through it.
                response["Content-Security-Policy"] = "frame-ancestors 'none'"
                response["Cross-Origin-Resource-Policy"] = "same-origin"
                response["X-Content-Type-Options"] = "nosniff"
            await send(message)

        await self._app(scope, receive, protect)

    @staticmethod
    def _is_foreign(headers: Headers, host: str) -> bool:
        # Browsers always send an origin with changes. Local scripts may leave it out.
        origin = headers.get("origin")
        return origin is not None and urlsplit(origin).netloc != host
