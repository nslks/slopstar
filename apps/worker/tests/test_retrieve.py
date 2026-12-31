"""Retrieval from a local server with generated media. The test network has no internet."""

import subprocess
import threading
from collections.abc import Iterator
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

import pytest

from slopstar_api.processing import (
    PreparationError,
    StageContext,
    SupersededError,
    TransientPreparationError,
)
from slopstar_worker import ytdlp
from slopstar_worker.retrieve import RetrieveStage
from slopstar_worker.ytdlp import YtDlpMediaSource

VIDEO = "abcdefghi-_"
CODECS = ["-c:v", "libx264", "-preset", "ultrafast", "-pix_fmt", "yuv420p", "-c:a", "aac"]


def ffmpeg(*arguments: str) -> None:
    subprocess.run(["ffmpeg", "-v", "error", *arguments], check=True, timeout=60)


class Handler(SimpleHTTPRequestHandler):
    def do_GET(self) -> None:
        name = self.path.strip("/")
        if name.isdecimal():
            self.send_error(int(name))
        elif name == "broken.mp4":
            self.send_response(200)
            self.send_header("Content-Type", "video/mp4")
            self.send_header("Content-Length", "1000000")
            self.end_headers()
            self.wfile.write(b"0" * 1000)
        else:
            super().do_GET()

    do_HEAD = do_GET

    def log_message(self, *_: object) -> None:
        pass


@pytest.fixture(scope="module")
def server(tmp_path_factory: pytest.TempPathFactory) -> Iterator[str]:
    root = tmp_path_factory.mktemp("media")
    picture = ["-f", "lavfi", "-i", "testsrc=size=320x180:rate=10:duration=2"]
    sound = ["-f", "lavfi", "-i", "sine=frequency=440:duration=2"]
    ffmpeg(*picture, *sound, *CODECS, "-movflags", "+faststart", str(root / "song.mp4"))
    ffmpeg("-i", str(root / "song.mp4"), "-an", "-c", "copy", str(root / "silent.mp4"))
    ffmpeg("-i", str(root / "song.mp4"), "-c", "copy", "-f", "dash", str(root / "split.mpd"))
    http = ThreadingHTTPServer(("127.0.0.1", 0), partial(Handler, directory=str(root)))
    threading.Thread(target=http.serve_forever, daemon=True).start()
    yield f"http://127.0.0.1:{http.server_port}"
    http.shutdown()


class Reports:
    def __init__(self, superseded: bool = False) -> None:
        self.values: list[float | None] = []
        self.superseded = superseded

    def __call__(self, progress: float | None = None) -> None:
        self.values.append(progress)
        if self.superseded:
            raise SupersededError


def retrieve(url: str, workspace: Path, reports: Reports | None = None) -> None:
    context = StageContext(VIDEO, workspace, reports or Reports())
    RetrieveStage(YtDlpMediaSource(lambda _: url), required_bytes=0).run(context)


@pytest.mark.parametrize("name", ["song.mp4", "split.mpd"])
def test_stores_one_video_with_sound(server: str, tmp_path: Path, name: str) -> None:
    reports = Reports()
    retrieve(f"{server}/{name}", tmp_path, reports)
    assert ytdlp._stream_kinds(tmp_path / "source.mp4") == {"video", "audio"}
    assert reports.values
    assert all(value is None or 0 <= value <= 1 for value in reports.values)


def test_reuses_a_completed_download(server: str, tmp_path: Path) -> None:
    retrieve(f"{server}/song.mp4", tmp_path)
    retrieve(f"{server}/404", tmp_path)


@pytest.mark.parametrize(
    ("path", "transient", "reason"),
    [
        ("404", False, "source_unavailable"),
        ("silent.mp4", False, "source_unavailable"),
        ("403", True, "network_error"),
        ("429", True, "network_error"),
        ("503", True, "network_error"),
        ("broken.mp4", True, "network_error"),
    ],
)
def test_explains_failures(
    server: str, tmp_path: Path, path: str, transient: bool, reason: str
) -> None:
    with pytest.raises(PreparationError) as caught:
        retrieve(f"{server}/{path}", tmp_path)
    assert isinstance(caught.value, TransientPreparationError) is transient
    assert caught.value.reason == reason
    assert not (tmp_path / "source.mp4").exists()


def test_unreachable_host_is_temporary(tmp_path: Path) -> None:
    with pytest.raises(TransientPreparationError):
        retrieve("http://127.0.0.1:1/song.mp4", tmp_path)


def test_stops_when_the_entry_is_removed(server: str, tmp_path: Path) -> None:
    with pytest.raises(SupersededError):
        retrieve(f"{server}/song.mp4", tmp_path, Reports(superseded=True))
    assert not (tmp_path / "source.mp4").exists()


@pytest.mark.parametrize(
    ("info", "reason"),
    [
        ({"duration": ytdlp.MAX_DURATION + 1}, "source_too_long"),
        ({"live_status": "is_live"}, "source_unavailable"),
    ],
)
def test_rejects_unsuitable_videos(info: dict[str, object], reason: str) -> None:
    with pytest.raises(PreparationError) as caught:
        ytdlp._reject_unsuitable(info)
    assert caught.value.reason == reason


def test_uses_the_youtube_page_without_credentials() -> None:
    assert ytdlp._youtube_page(VIDEO) == f"https://www.youtube.com/watch?v={VIDEO}"


def test_a_full_disk_stops_before_the_download(tmp_path: Path) -> None:
    class Unused:
        def fetch(self, context: StageContext, target: Path) -> None:
            raise AssertionError

    stage = RetrieveStage(Unused(), required_bytes=2**63)
    with pytest.raises(PreparationError) as caught:
        stage.run(StageContext(VIDEO, tmp_path, lambda progress=None: None))
    assert caught.value.reason == "storage_full"
