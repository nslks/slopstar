import time
from collections.abc import Callable
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from slopstar_api.queue import QueueProbe, connect_for_requests

Connect = Callable[..., TestClient]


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
def test_reports_services(
    connect_services: Connect, queue: bool, worker: bool, expected: dict[str, bool]
) -> None:
    response = connect_services(probe=FakeProbe(queue, worker)).get("/api/health")
    assert response.status_code == 200
    assert response.json() == expected


def test_unreachable_queue_is_reported_quickly() -> None:
    probe = QueueProbe(connect_for_requests("redis://127.0.0.1:1/0"))
    started = time.monotonic()
    assert probe.queue_available() is False
    assert probe.worker_available() is False
    assert time.monotonic() - started < 3


def test_serves_web_client_beside_the_api(connect_services: Connect, tmp_path: Path) -> None:
    (tmp_path / "index.html").write_text("<title>SlopStar</title>")
    client = connect_services(str(tmp_path), probe=FakeProbe(True, True))
    assert "SlopStar" in client.get("/").text
    assert client.get("/api/health").json() == {"queue": True, "worker": True}
