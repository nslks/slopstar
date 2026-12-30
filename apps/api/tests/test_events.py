import asyncio
import json
from collections.abc import AsyncIterator
from pathlib import Path

import httpx
import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient
from redis import Redis

from slopstar_api.database import open_database, upgrade
from slopstar_api.library import LibraryService
from slopstar_api.library import events as library_events
from slopstar_api.library.events import snapshots
from slopstar_api.library.http import create_router
from slopstar_api.library.oembed import OEmbedMetadataSource
from slopstar_api.library.storage import SqlLibraryRepository
from slopstar_api.processing.rq_queue import RqPreparationQueue
from slopstar_api.processing.song_files import SongFiles
from slopstar_api.session import GameSession


@pytest.fixture(autouse=True)
def fast_polls(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(library_events, "POLL_INTERVAL", 0.001)


async def take(stream: AsyncIterator[str], count: int) -> list[str]:
    return [await asyncio.wait_for(anext(stream), 5) for _ in range(count)]


def test_sends_the_state_first_and_then_changes_only() -> None:
    states = iter(["[]", "[]", "[1]", "[1]", "[]"])
    events = asyncio.run(take(snapshots(lambda: next(states)), 3))
    assert events == [f"event: entries\ndata: {data}\n\n" for data in ("[]", "[1]", "[]")]


def test_keeps_a_quiet_connection_alive() -> None:
    events = asyncio.run(take(snapshots(lambda: "[]"), 3))
    assert events[1:] == [": keep-alive\n\n"] * 2


def test_event_data_equals_the_rest_snapshot(tmp_path: Path) -> None:
    engine = open_database(tmp_path)
    upgrade(engine)
    offline = httpx.MockTransport(lambda _: httpx.Response(404))
    service = LibraryService(
        SqlLibraryRepository(engine),
        OEmbedMetadataSource(offline),
        RqPreparationQueue(Redis()),
        SongFiles(tmp_path),
        GameSession(),
    )
    router = create_router(service)
    app = FastAPI()
    app.include_router(router)
    song = {"url": "https://youtu.be/abcdefghi-_", "title": "Tïtle\nline", "artist": "Band"}
    client = TestClient(app)
    assert client.post("/api/library/entries", json=song).status_code == 201

    [route] = [r for r in router.routes if getattr(r, "path", "").endswith("/events")]
    response = route.endpoint()  # type: ignore[attr-defined]
    assert response.media_type == "text/event-stream"
    [event] = asyncio.run(take(response.body_iterator, 1))
    name, data = event.strip().split("\n")
    assert name == "event: entries"
    snapshot = client.get("/api/library/entries").json()
    assert json.loads(data.removeprefix("data: ")) == snapshot
    assert snapshot[0]["title"] == "Tïtle\nline"
