from collections.abc import Callable, Iterator
from dataclasses import replace
from pathlib import Path
from typing import Any

import httpx
import pytest
from fastapi.testclient import TestClient
from redis import Redis
from sqlalchemy import Engine

from slopstar_api.database import open_database, upgrade
from slopstar_api.library import LibraryService, PreparationJob
from slopstar_api.library.oembed import OEmbedMetadataSource
from slopstar_api.library.storage import SqlLibraryRepository
from slopstar_api.main import Services, create_app
from slopstar_api.phones import PhoneLink
from slopstar_api.phones.storage import RedisMailbox
from slopstar_api.processing.song_files import SongFiles
from slopstar_api.session import GameSession
from slopstar_api.settings.storage import SqlSettingsRepository

Connect = Callable[..., TestClient]


class NoProbe:
    def queue_available(self) -> bool:
        return False

    def worker_available(self) -> bool:
        return False


class NoRequests:
    def request(self, job: PreparationJob) -> None:
        pass


def offline(_: httpx.Request) -> httpx.Response:
    return httpx.Response(503)


@pytest.fixture
def engine(tmp_path: Path) -> Iterator[Engine]:
    engine = open_database(tmp_path)
    upgrade(engine)
    yield engine
    engine.dispose()


@pytest.fixture
def connect_services(tmp_path: Path, engine: Engine) -> Connect:
    """Build the application on a temporary data folder. Arguments replace its services."""

    def build(web_dir: str | None = None, **changes: Any) -> TestClient:
        songs = SongFiles(tmp_path)
        session = GameSession()
        services = Services(
            probe=NoProbe(),
            library=LibraryService(
                SqlLibraryRepository(engine),
                OEmbedMetadataSource(httpx.MockTransport(offline)),
                NoRequests(),
                songs,
                session,
            ),
            songs=songs,
            session=session,
            settings=SqlSettingsRepository(engine),
            phones=PhoneLink(RedisMailbox(Redis())),
        )
        app = create_app(replace(services, **changes), web_dir)
        return TestClient(app, base_url="http://localhost:4040")

    return build
