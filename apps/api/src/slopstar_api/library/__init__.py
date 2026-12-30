"""Song identity and metadata. Other contexts import from this package only."""

from slopstar_api.library._domain import (
    DuplicateEntryError,
    EntryStatus,
    LibraryEntry,
    LibraryRepository,
    NotFailedError,
    NowPlayingError,
    UnknownEntryError,
)
from slopstar_api.library._links import InvalidLinkError, parse_video_id
from slopstar_api.library._metadata import (
    MetadataSource,
    MetadataUnavailableError,
    SuggestedMetadata,
    VideoDescription,
    suggest,
)
from slopstar_api.library._preparation import (
    PreparationJob,
    PreparationRequests,
    PreparationTracker,
    job_of,
)
from slopstar_api.library._service import (
    CurrentRound,
    LibraryService,
    LinkPreview,
    StoredSongs,
    Submission,
)

__all__ = [
    "CurrentRound",
    "DuplicateEntryError",
    "EntryStatus",
    "InvalidLinkError",
    "LibraryEntry",
    "LibraryRepository",
    "LibraryService",
    "LinkPreview",
    "MetadataSource",
    "MetadataUnavailableError",
    "NotFailedError",
    "NowPlayingError",
    "PreparationJob",
    "PreparationRequests",
    "PreparationTracker",
    "StoredSongs",
    "Submission",
    "SuggestedMetadata",
    "UnknownEntryError",
    "VideoDescription",
    "job_of",
    "parse_video_id",
    "suggest",
]
