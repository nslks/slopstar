"""Rules for library entries."""

from dataclasses import dataclass
from datetime import datetime
from enum import StrEnum
from typing import Protocol

from slopstar_api.library._links import VIDEO_ID


class EntryStatus(StrEnum):
    QUEUED = "queued"
    PROCESSING = "processing"
    READY = "ready"
    FAILED = "failed"


class DuplicateEntryError(Exception):
    """The library already contains this video."""


class UnknownEntryError(Exception):
    """The library does not contain this video."""


class NowPlayingError(Exception):
    """The song is part of the current round."""


class NotFailedError(Exception):
    """Only failed entries can be retried."""


@dataclass(frozen=True, kw_only=True)
class LibraryEntry:
    """One song, identified by its YouTube video ID."""

    video_id: str
    title: str
    artist: str
    added_at: datetime
    job_id: str
    retries: int = 0
    not_before: datetime | None = None
    status: EntryStatus = EntryStatus.QUEUED
    stage: str | None = None
    progress: float | None = None
    error: str | None = None
    duration_ms: int | None = None

    def __post_init__(self) -> None:
        if not VIDEO_ID.fullmatch(self.video_id):
            raise ValueError("Invalid video ID")
        if self.added_at.tzinfo is None:
            raise ValueError("added_at needs a time zone")
        if self.not_before and self.status is not EntryStatus.QUEUED:
            raise ValueError("Only a queued entry waits")
        processing = self.status is EntryStatus.PROCESSING
        if processing != (self.stage is not None):
            raise ValueError("Exactly the processing status names a stage")
        if self.progress is not None and not (processing and 0 <= self.progress <= 1):
            raise ValueError("Progress lies between 0 and 1 while processing")
        if (self.status is EntryStatus.FAILED) != (self.error is not None):
            raise ValueError("Exactly the failed status explains an error")
        if self.duration_ms is not None and self.duration_ms <= 0:
            raise ValueError("A duration is positive")


class LibraryRepository(Protocol):
    def add(self, entry: LibraryEntry) -> None:
        """Store a new entry or raise DuplicateEntryError."""

    def get(self, video_id: str) -> LibraryEntry | None: ...

    def list(self) -> list[LibraryEntry]:
        """Return all entries, newest first."""

    def advance(self, current: LibraryEntry, changed: LibraryEntry) -> bool:
        """Store changed preparation fields unless job, retries or status moved on meanwhile."""

    def rename(self, video_id: str, title: str, artist: str) -> LibraryEntry:
        """Store corrected names or raise UnknownEntryError."""

    def remove(self, video_id: str) -> None:
        """Delete an entry permanently or raise UnknownEntryError."""
