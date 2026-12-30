import time
from pathlib import Path

import pytest
from fastapi.testclient import TestClient
from redis import Redis

from slopstar_api.database import open_database
from slopstar_api.library import LibraryService
from slopstar_api.library.oembed import OEmbedMetadataSource
from slopstar_api.library.storage import SqlLibraryRepository
from slopstar_api.main import create_app
from slopstar_api.processing.rq_queue import RqPreparationQueue
from slopstar_api.processing.song_files import SongFiles
from slopstar_api.queue import QueueProbe, connect_for_requests

# Health checks never touch the library.
LIBRARY = LibraryService(
    SqlLibraryRepository(open_database(Path("/tmp"))),
    OEmbedMetadataSource(),
    RqPreparationQueue(Redis()),
)


class FakeProbe:
    def __init__(self, queue: bool, worker: bool) -> None:
        self.queue = queue
        self.worker = worker

    def queue_available(self) -> bool:
        return self.queue

    def worker_available(self) -> bool:
        return self.worker


@pytest.mark.parametrize(
    ("queue", "worker", "expected"),
    [
        (True, True, {"queue": True, "worker": True}),
        (True, False, {"queue": True, "worker": False}),
        (False, True, {"queue": False, "worker": False}),
    ],
)
def test_reports_services(queue: bool, worker: bool, expected: dict[str, bool]) -> None:
    response = TestClient(
        create_app(FakeProbe(queue, worker), LIBRARY, SongFiles(Path("/tmp")))
    ).get("/api/health")
    assert response.status_code == 200
    assert response.json() == expected


def test_unreachable_queue_is_reported_quickly() -> None:
    probe = QueueProbe(connect_for_requests("redis://127.0.0.1:1/0"))
    started = time.monotonic()
    assert probe.queue_available() is False
    assert probe.worker_available() is False
    assert time.monotonic() - started < 3


def test_serves_web_client_beside_the_api(tmp_path: Path) -> None:
    (tmp_path / "index.html").write_text("<title>SlopStar</title>")
    client = TestClient(
        create_app(FakeProbe(True, True), LIBRARY, SongFiles(Path("/tmp")), str(tmp_path))
    )
    assert "SlopStar" in client.get("/").text
    assert client.get("/api/health").json() == {"queue": True, "worker": True}
