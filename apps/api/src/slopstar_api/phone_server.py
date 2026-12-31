"""Optional HTTPS server for phones in the local network. See ADR 0015.

Phones allow microphones on encrypted pages only. The certificate is made here and unknown
to every phone, so each browser shows a warning once.
"""

import ipaddress
import logging
import os
import subprocess
import sys
from collections.abc import AsyncIterator, Awaitable, Callable
from contextlib import asynccontextmanager
from pathlib import Path

import anyio
import uvicorn
from fastapi import FastAPI, Request, Response
from fastapi.responses import FileResponse, JSONResponse
from fastapi.staticfiles import StaticFiles
from redis.exceptions import RedisError

from slopstar_api.phones import Mailbox, PhoneLink
from slopstar_api.phones.http import create_guest_router
from slopstar_api.phones.storage import RedisMailbox
from slopstar_api.queue import connect_for_requests

logger = logging.getLogger(__name__)

ANNOUNCE_SECONDS = 10
MAX_BODY = 25_000
HEADERS = {
    "Cache-Control": "no-store",
    "Content-Security-Policy": "default-src 'self'; style-src 'self' 'unsafe-inline';"
    " img-src 'self' data:; frame-ancestors 'none'",
    "Referrer-Policy": "no-referrer",
    "X-Content-Type-Options": "nosniff",
}


def create_guest_app(mailbox: Mailbox, address: str, web_dir: Path) -> FastAPI:
    @asynccontextmanager
    async def announce(_: FastAPI) -> AsyncIterator[None]:
        async def repeat() -> None:
            while True:
                try:
                    await anyio.to_thread.run_sync(mailbox.announce, address)
                except RedisError:
                    logger.warning("The queue is unavailable")
                await anyio.sleep(ANNOUNCE_SECONDS)

        async with anyio.create_task_group() as tasks:
            tasks.start_soon(repeat)
            yield
            tasks.cancel_scope.cancel()

    # Strangers in the network learn nothing about the interface.
    app = FastAPI(lifespan=announce, docs_url=None, redoc_url=None, openapi_url=None)

    @app.middleware("http")
    async def protect(
        request: Request, call_next: Callable[[Request], Awaitable[Response]]
    ) -> Response:
        length = request.headers.get("content-length", "0")
        unsafe = request.method not in ("GET", "HEAD")
        if unsafe and (not length.isdecimal() or int(length) > MAX_BODY):
            return JSONResponse({"detail": "too_large"}, 413)
        if unsafe and request.headers.get("origin") not in (None, address):
            return JSONResponse({"detail": "foreign_origin"}, 403)
        response = await call_next(request)
        response.headers.update(HEADERS)
        return response

    @app.exception_handler(RedisError)
    async def unavailable(_: Request, __: Exception) -> JSONResponse:
        return JSONResponse({"detail": "unavailable"}, 503)

    app.include_router(create_guest_router(PhoneLink(mailbox)))

    @app.get("/")
    def page() -> FileResponse:
        return FileResponse(web_dir / "phone.html")

    app.mount("/assets", StaticFiles(directory=web_dir / "assets"))
    return app


def create_certificate(folder: Path, host: str) -> tuple[Path, Path]:
    """Reuse the certificate of this address, so phones warn once and not after every start."""
    try:
        name = f"IP:{ipaddress.ip_address(host)}"
    except ValueError:
        name = f"DNS:{host}"
    folder.mkdir(parents=True, exist_ok=True)
    key, certificate = folder / "key.pem", folder / "certificate.pem"
    used = folder / "name"
    month = str(30 * 24 * 60 * 60)
    check = ["openssl", "x509", "-checkend", month, "-noout", "-in", str(certificate)]
    known = used.exists() and used.read_text() == name
    if known and subprocess.run(check, capture_output=True).returncode == 0:
        return key, certificate
    command = ["openssl", "req", "-x509", "-newkey", "ec", "-pkeyopt", "ec_paramgen_curve:P-256"]
    command += ["-nodes", "-days", "397", "-subj", "/CN=SlopStar", "-keyout", str(key)]
    command += ["-out", str(certificate), "-addext", f"subjectAltName={name}"]
    command += ["-addext", "extendedKeyUsage=serverAuth"]
    subprocess.run(command, check=True, capture_output=True)
    key.chmod(0o600)
    used.write_text(name)
    return key, certificate


def main() -> None:
    host = os.environ.get("SLOPSTAR_PHONE_HOST", "")
    if not host:
        sys.exit("Set SLOPSTAR_PHONE_HOST to the address of this computer in your network.")
    port = os.environ.get("SLOPSTAR_PHONE_PORT", "4443")
    key, certificate = create_certificate(Path(os.environ["SLOPSTAR_CERTIFICATE_DIR"]), host)
    app = create_guest_app(
        RedisMailbox(connect_for_requests()),
        f"https://{host}:{port}",
        Path(os.environ["SLOPSTAR_WEB_DIR"]),
    )
    uvicorn.run(
        app,
        host="0.0.0.0",
        port=8443,
        ssl_keyfile=key,
        ssl_certfile=certificate,
        access_log=False,
        timeout_graceful_shutdown=2,
    )


if __name__ == "__main__":
    main()
