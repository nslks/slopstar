"""Use cases for adding songs."""

from collections.abc import Callable
from dataclasses import dataclass
from datetime import UTC, datetime

from slopstar_api.library._domain import DuplicateEntryError, LibraryEntry, LibraryRepository
from slopstar_api.library._links import parse_video_id
from slopstar_api.library._metadata import (
    MetadataSource,
    MetadataUnavailableError,
    SuggestedMetadata,
    suggest,
)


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


def _now() -> datetime:
    return datetime.now(UTC)


class LibraryService:
    def __init__(
        self,
        repository: LibraryRepository,
        metadata: MetadataSource,
        now: Callable[[], datetime] = _now,
    ) -> None:
        self._repository = repository
        self._metadata = metadata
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
            video_id=parse_video_id(link), title=title, artist=artist, added_at=self._now()
        )
        try:
            self._repository.add(entry)
        except DuplicateEntryError:
            existing = self._repository.get(entry.video_id)
            if existing is None:  # removed between the two calls
                raise
            return Submission(existing, created=False)
        return Submission(entry, created=True)
