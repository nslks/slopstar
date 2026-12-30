"""Song identity and metadata. Other contexts import from this package only."""

from slopstar_api.library._domain import (
    DuplicateEntryError,
    EntryStatus,
    LibraryEntry,
    LibraryRepository,
    UnknownEntryError,
)

__all__ = [
    "DuplicateEntryError",
    "EntryStatus",
    "LibraryEntry",
    "LibraryRepository",
    "UnknownEntryError",
]
