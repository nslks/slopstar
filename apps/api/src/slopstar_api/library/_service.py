"""Use cases for adding songs."""

from collections.abc import Callable
from dataclasses import dataclass, replace
from datetime import UTC, datetime
from typing import Protocol
from uuid import uuid4

from slopstar_api.library._domain import (
    DuplicateEntryError,
    EntryStatus,
    LibraryEntry,
    LibraryRepository,
    NotFailedError,
    NowPlayingError,
    UnknownEntryError,
)
from slopstar_api.library._links import parse_video_id
from slopstar_api.library._metadata import (
    MetadataSource,
    MetadataUnavailableError,
    SuggestedMetadata,
    suggest,
)
from slopstar_api.library._preparation import PreparationRequests, job_of


@dataclass(frozen=True)
class LinkPreview:
    """What is known about a link before the song is added."""

    video_id: str
    suggestion: SuggestedMetadata | None
    existing: LibraryEntry | None


@dataclass(frozen=True)
class Submission:
    entry: LibraryEntry
    created: bool


class StoredSongs(Protocol):
    """Files of prepared songs."""

    def delete(self, video_id: str) -> None: ...

    def duration_ms(self, video_id: str) -> int | None: ...


class CurrentRound(Protocol):
    def is_playing(self, video_id: str) -> bool: ...


def _now() -> datetime:
    return datetime.now(UTC)


class LibraryService:
    def __init__(
        self,
        repository: LibraryRepository,
        metadata: MetadataSource,
        requests: PreparationRequests,
        songs: StoredSongs,
        current_round: CurrentRound,
        now: Callable[[], datetime] = _now,
    ) -> None:
        self._repository = repository
        self._metadata = metadata
        self._requests = requests
        self._songs = songs
        self._round = current_round
        self._now = now

    def entries(self) -> list[LibraryEntry]:
        return self._repository.list()

    def entry(self, video_id: str) -> LibraryEntry | None:
        return self._repository.get(video_id)

    def preview(self, link: str) -> LinkPreview:
        """Check a link and suggest metadata for the user to correct."""
        video_id = parse_video_id(link)
        existing = self._repository.get(video_id)
        if existing:
            return LinkPreview(video_id, None, existing)
        try:
            suggestion = suggest(self._metadata.describe(video_id))
        except MetadataUnavailableError:
            suggestion = None
        return LinkPreview(video_id, suggestion, None)

    def submit(self, link: str, title: str, artist: str) -> Submission:
        """Queue a song, or return the entry that already has this video."""
        entry = LibraryEntry(
            video_id=parse_video_id(link),
            title=title,
            artist=artist,
            added_at=self._now(),
            job_id=uuid4().hex,
        )
        try:
            self._repository.add(entry)
        except DuplicateEntryError:
            existing = self._repository.get(entry.video_id)
            if existing is None:  # removed between the two calls
                raise
            return Submission(existing, created=False)
        self._requests.request(job_of(entry))
        return Submission(entry, created=True)

    def retry(self, video_id: str) -> LibraryEntry:
        """Start over with a new job, which invalidates every earlier one."""
        failed = self._repository.get(video_id)
        if failed is None:
            raise UnknownEntryError(video_id)
        if failed.status is not EntryStatus.FAILED:
            raise NotFailedError(video_id)
        queued = replace(
            failed, status=EntryStatus.QUEUED, error=None, job_id=uuid4().hex, retries=0
        )
        if not self._repository.advance(failed, queued):
            raise NotFailedError(video_id)
        self._requests.request(job_of(queued))
        return queued

    def rename(self, video_id: str, title: str, artist: str) -> LibraryEntry:
        return self._repository.rename(video_id, title, artist)

    def remove(self, video_id: str) -> None:
        """Delete an entry and its files permanently. A running job stops by itself."""
        if self._round.is_playing(video_id):
            raise NowPlayingError(video_id)
        self._repository.remove(video_id)
        self._songs.delete(video_id)

    def fill_durations(self) -> None:
        """Add the duration to songs that an earlier version prepared."""
        for entry in self._repository.list():
            if entry.status is EntryStatus.READY and entry.duration_ms is None:
                duration_ms = self._songs.duration_ms(entry.video_id)
                self._repository.advance(entry, replace(entry, duration_ms=duration_ms))
