"""Suggest an artist and title from what a video page reports."""

import re
from dataclasses import dataclass
from typing import Protocol


class MetadataUnavailableError(Exception):
    """The source reports nothing about this video."""


@dataclass(frozen=True)
class VideoDescription:
    title: str
    channel: str


@dataclass(frozen=True)
class SuggestedMetadata:
    title: str
    artist: str


class MetadataSource(Protocol):
    def describe(self, video_id: str) -> VideoDescription:
        """Describe a video or raise MetadataUnavailableError."""


# Bracketed notes about the recording, such as "(Official Video)" or "[4K Remaster]".
NOTE = re.compile(
    r"\s*[(\[][^()\[\]]*\b(?:official|video|audio|lyrics?|visuali[sz]er|remaster(?:ed)?|hd|hq|4k)\b"
    r"[^()\[\]]*[)\]]",
    re.IGNORECASE,
)
SEPARATOR = re.compile(r"\s+[-–—]\s+")
CHANNEL_SUFFIX = re.compile(r"(?:\s+-\s+Topic|\s*VEVO)$")


def suggest(description: VideoDescription) -> SuggestedMetadata:
    """Split "Artist - Title", or fall back to the channel as the artist."""
    title = NOTE.sub("", description.title).strip() or description.title.strip()
    channel = CHANNEL_SUFFIX.sub("", description.channel.strip()).strip()
    parts = SEPARATOR.split(title, maxsplit=1)
    if len(parts) == 2 and all(parts):
        return SuggestedMetadata(title=parts[1], artist=parts[0])
    return SuggestedMetadata(title=title, artist=channel)
