"""Library behavior through HTTP. No test contacts YouTube."""

from collections.abc import Callable, Iterator
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import httpx
import pytest
from fastapi.testclient import TestClient

from slopstar_api.database import open_database, upgrade
from slopstar_api.library import (
    InvalidLinkError,
    LibraryService,
    PreparationJob,
    PreparationTracker,
    SuggestedMetadata,
    VideoDescription,
    parse_video_id,
    suggest,
)
from slopstar_api.library.oembed import OEmbedMetadataSource
from slopstar_api.library.storage import SqlLibraryRepository
from slopstar_api.main import create_app
from slopstar_api.processing.song_files import SongFiles

VIDEO = "abcdefghi-_"
SONG = {"url": f"https://youtu.be/{VIDEO}", "title": "Song", "artist": "Band"}
Handler = Callable[[httpx.Request], httpx.Response]


class RecordedRequests:
    def __init__(self) -> None:
        self.jobs: list[PreparationJob] = []

    def request(self, job: PreparationJob) -> None:
        self.jobs.append(job)


class NoProbe:
    def queue_available(self) -> bool:
        return False

    def worker_available(self) -> bool:
        return False


def found(_: httpx.Request) -> httpx.Response:
    return httpx.Response(200, json={"title": "Band - Song (Official Video)", "author_name": "X"})


@pytest.fixture
def connect(tmp_path: Path) -> Iterator[Callable[[Handler], TestClient]]:
    engine = open_database(tmp_path)
    upgrade(engine)

    def build(handler: Handler) -> TestClient:
        metadata = OEmbedMetadataSource(httpx.MockTransport(handler))
        return TestClient(
            create_app(
                NoProbe(),
                LibraryService(SqlLibraryRepository(engine), metadata, RecordedRequests()),
                SongFiles(tmp_path),
            )
        )

    yield build
    engine.dispose()


@pytest.mark.parametrize(
    "link",
    [
        f"https://www.youtube.com/watch?v={VIDEO}",
        f"http://youtube.com/watch?list=PL1&v={VIDEO}&t=42s#x",
        f"https://m.youtube.com/watch/?v={VIDEO}",
        f"https://music.youtube.com/watch?v={VIDEO}&si=share",
        f"https://YOUTU.BE/{VIDEO}?si=share",
        f"https://www.youtube.com/shorts/{VIDEO}",
        f"https://www.youtube.com/live/{VIDEO}?feature=shared",
        f"https://www.youtube-nocookie.com/embed/{VIDEO}",
        f"  youtube.com/watch?v={VIDEO}\n",
    ],
)
def test_equivalent_links_share_one_id(link: str) -> None:
    assert parse_video_id(link) == VIDEO


@pytest.mark.parametrize(
    "link",
    [
        "",
        VIDEO,
        "https://vimeo.com/12345678901",
        f"https://youtube.com.evil.test/watch?v={VIDEO}",
        f"https://evil.test/https://youtu.be/{VIDEO}",
        f"https://youtube.com@evil.test/watch?v={VIDEO}",
        f"https://user@youtube.com/watch?v={VIDEO}",
        f"https://youtube.com:8080/watch?v={VIDEO}",
        f"ftp://youtube.com/watch?v={VIDEO}",
        "https://www.youtube.com/watch?v=short",
        f"https://www.youtube.com/watch?v={VIDEO}&v=bbbbbbbbbbb",
        "https://www.youtube.com/watch",
        "https://www.youtube.com/playlist?list=PL1",
        "https://www.youtube.com/@channel",
        f"https://youtu.be/{VIDEO}/extra",
        "https://[broken/watch",
    ],
)
def test_rejects_other_links(link: str) -> None:
    with pytest.raises(InvalidLinkError):
        parse_video_id(link)


@pytest.mark.parametrize(
    ("title", "channel", "expected"),
    [
        ("Band - Song (Official Video) [4K]", "BandVEVO", ("Song", "Band")),
        ("Band – Song - Live", "Label", ("Song - Live", "Band")),
        ("Song (Part 2)", "Band - Topic", ("Song (Part 2)", "Band")),
        ("Song", "BandVEVO", ("Song", "Band")),
        ("Semi-Charmed", "Band", ("Semi-Charmed", "Band")),
        ("(Official Video)", "Band", ("(Official Video)", "Band")),
    ],
)
def test_suggests_title_and_artist(title: str, channel: str, expected: tuple[str, str]) -> None:
    assert suggest(VideoDescription(title, channel)) == SuggestedMetadata(*expected)


def test_preview_then_corrected_submission(connect: Callable[[Handler], TestClient]) -> None:
    client = connect(found)
    preview = client.post("/api/library/preview", json={"url": SONG["url"]}).json()
    assert preview == {
        "videoId": VIDEO,
        "suggestion": {"title": "Song", "artist": "Band"},
        "existing": None,
    }
    assert client.get("/api/library/entries").json() == []

    created = client.post("/api/library/entries", json=SONG | {"title": "  Corrected "})
    assert created.status_code == 201
    entry = created.json()
    assert (entry["title"], entry["status"]) == ("Corrected", "queued")
    assert client.get(f"/api/library/entries/{VIDEO}").json() == entry

    again = client.post("/api/library/preview", json={"url": f"youtube.com/shorts/{VIDEO}"})
    assert again.json() == {"videoId": VIDEO, "suggestion": None, "existing": entry}


def test_duplicates_return_the_unchanged_entry(connect: Callable[[Handler], TestClient]) -> None:
    client = connect(found)
    first = client.post("/api/library/entries", json=SONG)
    link = f"https://music.youtube.com/watch?v={VIDEO}"
    second = client.post("/api/library/entries", json=SONG | {"url": link, "title": "Other"})
    assert (first.status_code, second.status_code) == (201, 200)
    assert second.json() == first.json()

    other = SONG | {"url": "https://youtu.be/bbbbbbbbbbb"}
    assert client.post("/api/library/entries", json=other).status_code == 201
    assert len(client.get("/api/library/entries").json()) == 2


def test_concurrent_submissions_create_one_entry(connect: Callable[[Handler], TestClient]) -> None:
    client = connect(found)
    with ThreadPoolExecutor(8) as pool:
        codes = list(
            pool.map(
                lambda _: client.post("/api/library/entries", json=SONG).status_code, range(16)
            )
        )
    assert sorted(codes) == [200] * 15 + [201]


def offline(request: httpx.Request) -> httpx.Response:
    raise httpx.ConnectError("offline", request=request)


@pytest.mark.parametrize(
    "handler",
    [
        offline,
        lambda _: httpx.Response(401),
        lambda _: httpx.Response(404),
        lambda _: httpx.Response(200, text="<html>"),
        lambda _: httpx.Response(200, json={"title": None}),
    ],
)
def test_missing_metadata_leaves_the_names_to_the_user(
    connect: Callable[[Handler], TestClient], handler: Handler
) -> None:
    client = connect(handler)
    preview = client.post("/api/library/preview", json={"url": SONG["url"]})
    assert preview.status_code == 200
    assert preview.json()["suggestion"] is None
    assert client.post("/api/library/entries", json=SONG).status_code == 201


def test_metadata_request_contains_only_the_video(
    connect: Callable[[Handler], TestClient],
) -> None:
    requests: list[httpx.Request] = []

    def record(request: httpx.Request) -> httpx.Response:
        requests.append(request)
        return found(request)

    link = f"https://youtu.be/{VIDEO}?si=private-share-token"
    connect(record).post("/api/library/preview", json={"url": link})
    assert [request.url.host for request in requests] == ["www.youtube.com"]
    assert requests[0].url.params["url"] == f"https://www.youtube.com/watch?v={VIDEO}"
    assert "private-share-token" not in str(requests[0].url)


def test_reports_invalid_input(connect: Callable[[Handler], TestClient]) -> None:
    client = connect(found)
    wrong = "https://vimeo.com/1"
    for path, body in (("preview", {"url": wrong}), ("entries", SONG | {"url": wrong})):
        response = client.post(f"/api/library/{path}", json=body)
        assert (response.status_code, response.json()) == (400, {"detail": "invalid_link"})
    for change in ({"title": "  "}, {"artist": "x" * 201}):
        assert client.post("/api/library/entries", json=SONG | change).status_code == 422
    missing = client.get("/api/library/entries/bbbbbbbbbbb")
    assert (missing.status_code, missing.json()) == (404, {"detail": "unknown_entry"})


def test_only_failed_entries_can_be_retried(tmp_path: Path) -> None:
    engine = open_database(tmp_path)
    upgrade(engine)
    repository = SqlLibraryRepository(engine)
    requests = RecordedRequests()
    metadata = OEmbedMetadataSource(httpx.MockTransport(found))
    client = TestClient(
        create_app(NoProbe(), LibraryService(repository, metadata, requests), SongFiles(tmp_path))
    )
    retry = f"/api/library/entries/{VIDEO}/retry"
    assert client.post(retry).status_code == 404
    client.post("/api/library/entries", json=SONG)
    assert client.post(retry).json() == {"detail": "not_failed"}

    [first] = requests.jobs
    tracker = PreparationTracker(repository)
    assert tracker.claim(first, "retrieve")
    assert client.post(retry).status_code == 409
    assert tracker.fail(first, "no_vocals")
    response = client.post(retry)
    assert response.status_code == 202
    assert (response.json()["status"], response.json()["error"]) == ("queued", None)
    second = requests.jobs[-1]
    assert second.job_id != first.job_id
    assert tracker.claim(first, "retrieve") is None
