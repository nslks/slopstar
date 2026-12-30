"""HTTP application serving the API and, when built, the web client."""

import os
from pathlib import Path
from typing import Protocol

from fastapi import FastAPI
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel

from slopstar_api.database import open_database, upgrade
from slopstar_api.queue import QueueProbe, connect_for_requests


class Health(BaseModel):
    """Availability of the services behind the application."""

    queue: bool
    worker: bool


class ServiceProbe(Protocol):
    def queue_available(self) -> bool: ...

    def worker_available(self) -> bool: ...


def create_app(probe: ServiceProbe, web_dir: str | None = None) -> FastAPI:
    app = FastAPI(title="SlopStar", version="0.0.0")

    @app.get("/api/health", operation_id="readHealth")
    def read_health() -> Health:
        queue = probe.queue_available()
        return Health(queue=queue, worker=queue and probe.worker_available())

    if web_dir:
        app.mount("/", StaticFiles(directory=web_dir, html=True), name="web")
    return app


def create_configured_app() -> FastAPI:
    upgrade(open_database(Path(os.environ["SLOPSTAR_DATA_DIR"])))
    return create_app(QueueProbe(connect_for_requests()), os.environ.get("SLOPSTAR_WEB_DIR"))
