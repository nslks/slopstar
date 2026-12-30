"""Song identity and metadata. Other contexts import from this package only."""

from slopstar_api.library._domain import (
    DuplicateEntryError,
    EntryStatus,
    LibraryEntry,
    LibraryRepository,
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
from slopstar_api.library._service import LibraryService, LinkPreview, Submission

__all__ = [
    "DuplicateEntryError",
    "EntryStatus",
    "InvalidLinkError",
    "LibraryEntry",
    "LibraryRepository",
    "LibraryService",
    "LinkPreview",
    "MetadataSource",
    "MetadataUnavailableError",
    "Submission",
    "SuggestedMetadata",
    "UnknownEntryError",
    "VideoDescription",
    "parse_video_id",
    "suggest",
]
