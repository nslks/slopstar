"""Store published songs as folders with a document and its media."""

import re
import shutil
from collections.abc import Iterable
from pathlib import Path

from slopstar_api.processing.song import SongDocument

DOCUMENT = "song.json"
VIDEO_ID = re.compile(r"[A-Za-z0-9_-]{11}")


class SongFiles:
    def __init__(self, data_dir: Path) -> None:
        self._root = data_dir / "songs"

    def publish(self, song: SongDocument, prepared: Path) -> None:
        """Move a complete folder into the library and replace an earlier version."""
        for name in (song.media.video, song.media.backing, song.media.vocals):
            if not (prepared / name).is_file():
                raise FileNotFoundError(name)
        (prepared / DOCUMENT).write_text(song.model_dump_json(by_alias=True))
        self._root.mkdir(exist_ok=True)
        target = self._root / song.video_id
        # A leading dot marks the old version, which keep_only removes after a crash.
        old = self._root / f".{song.video_id}"
        shutil.rmtree(old, ignore_errors=True)
        if target.exists():
            target.rename(old)
        prepared.rename(target)
        shutil.rmtree(old, ignore_errors=True)

    def read(self, video_id: str) -> SongDocument | None:
        path = self._folder(video_id) / DOCUMENT
        return SongDocument.model_validate_json(path.read_bytes()) if path.is_file() else None

    def media(self, video_id: str, name: str) -> Path | None:
        """Return a file only if the document names it."""
        song = self.read(video_id)
        if song and name in (song.media.video, song.media.backing, song.media.vocals):
            return self._folder(video_id) / name
        return None

    def keep_only(self, video_ids: Iterable[str]) -> None:
        kept = set(video_ids)
        for path in self._root.iterdir() if self._root.is_dir() else ():
            if path.name not in kept:
                shutil.rmtree(path, ignore_errors=True)

    def _folder(self, video_id: str) -> Path:
        if not VIDEO_ID.fullmatch(video_id):
            return self._root / ".missing"
        return self._root / video_id
