"""HTTP application serving the API and, when built, the web client."""

import os
from dataclasses import dataclass
from pathlib import Path
from typing import Protocol

from fastapi import FastAPI
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel

from slopstar_api.access import LocalAccess
from slopstar_api.database import open_database, upgrade
from slopstar_api.library import LibraryService
from slopstar_api.library.http import create_router as create_library_router
from slopstar_api.library.oembed import OEmbedMetadataSource
from slopstar_api.library.storage import SqlLibraryRepository
from slopstar_api.processing.http import create_router as create_song_router
from slopstar_api.processing.rq_queue import RqPreparationQueue
from slopstar_api.processing.song_files import SongFiles
from slopstar_api.queue import QueueProbe, connect_for_requests
from slopstar_api.session import GameSession
from slopstar_api.session.http import create_router as create_session_router
from slopstar_api.settings import SettingsRepository
from slopstar_api.settings.http import create_router as create_settings_router
from slopstar_api.settings.storage import SqlSettingsRepository


class Health(BaseModel):
    """Availability of the services behind the application."""

    queue: bool
    worker: bool


class ServiceProbe(Protocol):
    def queue_available(self) -> bool: ...

    def worker_available(self) -> bool: ...


@dataclass(frozen=True, kw_only=True)
class Services:
    """Everything the HTTP interface works with."""

    probe: ServiceProbe
    library: LibraryService
    songs: SongFiles
    session: GameSession
    settings: SettingsRepository


def create_app(services: Services, web_dir: str | None = None) -> FastAPI:
    app = FastAPI(title="SlopStar", version="0.0.0")
    app.add_middleware(LocalAccess)
    probe = services.probe

    @app.get("/api/health", operation_id="readHealth")
    def read_health() -> Health:
        queue = probe.queue_available()
        return Health(queue=queue, worker=queue and probe.worker_available())

    app.include_router(create_library_router(services.library))
    app.include_router(create_song_router(services.songs))
    app.include_router(create_session_router(services.session))
    app.include_router(create_settings_router(services.settings))
    if web_dir:
        app.mount("/", StaticFiles(directory=web_dir, html=True), name="web")
    return app


def build_app(data_dir: Path, web_dir: str | None = None) -> FastAPI:
    engine = open_database(data_dir)
    upgrade(engine)
    redis = connect_for_requests()
    songs = SongFiles(data_dir)
    session = GameSession()
    library = LibraryService(
        SqlLibraryRepository(engine),
        OEmbedMetadataSource(),
        RqPreparationQueue(redis),
        songs,
        session,
    )
    library.fill_durations()
    services = Services(
        probe=QueueProbe(redis),
        library=library,
        songs=songs,
        session=session,
        settings=SqlSettingsRepository(engine),
    )
    return create_app(services, web_dir)


def create_configured_app() -> FastAPI:
    return build_app(Path(os.environ["SLOPSTAR_DATA_DIR"]), os.environ.get("SLOPSTAR_WEB_DIR"))
