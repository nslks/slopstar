"""Rules for library entries."""

import re
from dataclasses import dataclass
from datetime import datetime
from enum import StrEnum
from typing import Protocol

VIDEO_ID = re.compile(r"[A-Za-z0-9_-]{11}")


class EntryStatus(StrEnum):
    QUEUED = "queued"
    PROCESSING = "processing"
    READY = "ready"
    FAILED = "failed"


class DuplicateEntryError(Exception):
    """The library already contains this video."""


class UnknownEntryError(Exception):
    """The library does not contain this video."""


@dataclass(frozen=True, kw_only=True)
class LibraryEntry:
    """One song, identified by its YouTube video ID."""

    video_id: str
    title: str
    artist: str
    added_at: datetime
    status: EntryStatus = EntryStatus.QUEUED
    stage: str | None = None
    progress: float | None = None
    error: str | None = None

    def __post_init__(self) -> None:
        if not VIDEO_ID.fullmatch(self.video_id):
            raise ValueError("Invalid video ID")
        if self.added_at.tzinfo is None:
            raise ValueError("added_at needs a time zone")
        processing = self.status is EntryStatus.PROCESSING
        if processing != (self.stage is not None):
            raise ValueError("Exactly the processing status names a stage")
        if self.progress is not None and not (processing and 0 <= self.progress <= 1):
            raise ValueError("Progress lies between 0 and 1 while processing")
        if (self.status is EntryStatus.FAILED) != (self.error is not None):
            raise ValueError("Exactly the failed status explains an error")


class LibraryRepository(Protocol):
    def add(self, entry: LibraryEntry) -> None:
        """Store a new entry or raise DuplicateEntryError."""

    def get(self, video_id: str) -> LibraryEntry | None: ...

    def list(self) -> list[LibraryEntry]:
        """Return all entries, newest first."""

    def update(self, entry: LibraryEntry) -> None:
        """Replace an existing entry or raise UnknownEntryError."""

    def remove(self, video_id: str) -> None:
        """Delete an entry permanently or raise UnknownEntryError."""
