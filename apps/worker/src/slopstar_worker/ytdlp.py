"""Media source that uses yt-dlp without accounts, cookies or DRM circumvention."""

import json
import logging
import subprocess
import time
from collections.abc import Callable, Iterator
from pathlib import Path
from typing import Any

from yt_dlp import YoutubeDL
from yt_dlp.networking.exceptions import HTTPError, TransportError
from yt_dlp.utils import YoutubeDLError

from slopstar_api.processing import (
    FailureReason,
    PreparationError,
    StageContext,
    SupersededError,
    TransientPreparationError,
)

logger = logging.getLogger(__name__)

MAX_DURATION = 20 * 60
# H.264 and AAC play in every target browser. Direct MP4 files are the fallback.
FORMAT = "bv*[vcodec^=avc1][height<=?1080]+ba[acodec^=mp4a]/b[ext=mp4][height<=?1080]"
REPORT_INTERVAL = 1.0


def _youtube_page(video_id: str) -> str:
    return f"https://www.youtube.com/watch?v={video_id}"


def _causes(error: BaseException | None) -> Iterator[BaseException]:
    """Walk through the errors that yt-dlp wraps into each other."""
    seen: set[int] = set()
    pending = [error]
    while pending:
        current = pending.pop()
        if current is None or id(current) in seen:
            continue
        seen.add(id(current))
        yield current
        wrapped = getattr(current, "exc_info", None) or (None, None, None)
        pending += [wrapped[1], getattr(current, "cause", None), current.__cause__]


def _is_temporary(error: BaseException) -> bool:
    if isinstance(error, HTTPError):
        # YouTube answers 403 for expired or throttled media addresses.
        return error.status in (403, 408, 429) or error.status >= 500
    return isinstance(error, TransportError)


def _translate(error: YoutubeDLError, transferring: bool) -> Exception:
    causes = list(_causes(error))
    for cause in causes:
        if isinstance(cause, PreparationError | SupersededError):
            return cause
    # yt-dlp drops the cause of an aborted transfer. The source was available until then.
    if transferring or any(_is_temporary(cause) for cause in causes):
        return TransientPreparationError(FailureReason.NETWORK)
    return PreparationError(FailureReason.SOURCE_UNAVAILABLE)


def _reject_unsuitable(info: dict[str, Any]) -> None:
    if info.get("live_status") in ("is_live", "is_upcoming", "post_live"):
        raise PreparationError(FailureReason.SOURCE_UNAVAILABLE)
    if (info.get("duration") or 0) > MAX_DURATION:
        raise PreparationError(FailureReason.SOURCE_TOO_LONG)


class _Progress:
    """Combine the separate video and audio downloads into one value."""

    def __init__(self, context: StageContext) -> None:
        self._context = context
        self.started = False
        self._finished = 0
        self._last_report = float("-inf")

    def accept(self, info: dict[str, Any], *, incomplete: bool) -> None:
        """Serve as match filter. The final call follows format selection."""
        _reject_unsuitable(info)
        self.started = not incomplete

    def __call__(self, status: dict[str, Any]) -> None:
        if status["status"] == "finished":
            self._finished += 1
        elif time.monotonic() - self._last_report >= REPORT_INTERVAL:
            self._last_report = time.monotonic()
            self._context.report(self._share(status))

    def _share(self, status: dict[str, Any]) -> float | None:
        total = status.get("total_bytes") or status.get("total_bytes_estimate")
        if not total:
            return None
        files = len(status["info_dict"].get("requested_formats") or [None])
        files = max(files, self._finished + 1)
        return float(min(1, (self._finished + min(1, status["downloaded_bytes"] / total)) / files))


def _stream_kinds(path: Path) -> set[str]:
    command = ["ffprobe", "-v", "error", "-show_entries", "stream=codec_type", "-of", "json"]
    result = subprocess.run([*command, str(path)], capture_output=True, text=True, timeout=60)
    streams = json.loads(result.stdout or "{}").get("streams", [])
    return {stream["codec_type"] for stream in streams}


class YtDlpMediaSource:
    def __init__(self, page: Callable[[str], str] = _youtube_page) -> None:
        self._page = page

    def fetch(self, context: StageContext, target: Path) -> None:
        progress = _Progress(context)
        options = {
            "cachedir": False,
            "format": FORMAT,
            "fragment_retries": 3,
            "logger": logger,
            "match_filter": progress.accept,
            "merge_output_format": "mp4",
            "noplaylist": True,
            "noprogress": True,
            "outtmpl": str(target.with_suffix(".%(ext)s")),
            "progress_hooks": [progress],
            "quiet": True,
            "retries": 3,
            "socket_timeout": 20,
        }
        try:
            with YoutubeDL(options) as downloader:
                downloader.extract_info(self._page(context.video_id))
        except YoutubeDLError as error:
            logger.warning("Retrieval of %s failed: %s", context.video_id, error)
            raise _translate(error, progress.started) from error
        if not target.exists() or not {"video", "audio"} <= _stream_kinds(target):
            raise PreparationError(FailureReason.SOURCE_UNAVAILABLE)
