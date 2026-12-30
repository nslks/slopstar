"""HTTP application serving the API and, when built, the web client."""

import os
from pathlib import Path
from typing import Protocol

from fastapi import FastAPI
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel

from slopstar_api.database import open_database, upgrade
from slopstar_api.library import LibraryService
from slopstar_api.library.http import create_router as create_library_router
from slopstar_api.library.oembed import OEmbedMetadataSource
from slopstar_api.library.storage import SqlLibraryRepository
from slopstar_api.processing.http import create_router as create_song_router
from slopstar_api.processing.rq_queue import RqPreparationQueue
from slopstar_api.processing.song_files import SongFiles
from slopstar_api.queue import QueueProbe, connect_for_requests


class Health(BaseModel):
    """Availability of the services behind the application."""

    queue: bool
    worker: bool


class ServiceProbe(Protocol):
    def queue_available(self) -> bool: ...

    def worker_available(self) -> bool: ...


def create_app(
    probe: ServiceProbe, library: LibraryService, songs: SongFiles, web_dir: str | None = None
) -> FastAPI:
    app = FastAPI(title="SlopStar", version="0.0.0")

    @app.get("/api/health", operation_id="readHealth")
    def read_health() -> Health:
        queue = probe.queue_available()
        return Health(queue=queue, worker=queue and probe.worker_available())

    app.include_router(create_library_router(library))
    app.include_router(create_song_router(songs))
    if web_dir:
        app.mount("/", StaticFiles(directory=web_dir, html=True), name="web")
    return app


def build_app(data_dir: Path, web_dir: str | None = None) -> FastAPI:
    engine = open_database(data_dir)
    upgrade(engine)
    redis = connect_for_requests()
    library = LibraryService(
        SqlLibraryRepository(engine), OEmbedMetadataSource(), RqPreparationQueue(redis)
    )
    return create_app(QueueProbe(redis), library, SongFiles(data_dir), web_dir)


def create_configured_app() -> FastAPI:
    return build_app(Path(os.environ["SLOPSTAR_DATA_DIR"]), os.environ.get("SLOPSTAR_WEB_DIR"))
