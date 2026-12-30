"""Recognize YouTube video links."""

import re
from urllib.parse import parse_qs, urlsplit

VIDEO_ID = re.compile(r"[A-Za-z0-9_-]{11}")
WATCH_HOSTS = frozenset(
    f"{prefix}{domain}"
    for prefix in ("", "www.", "m.", "music.")
    for domain in ("youtube.com", "youtube-nocookie.com")
)
SHORT_HOSTS = frozenset({"youtu.be", "www.youtu.be"})
ID_PATHS = frozenset({"embed", "live", "shorts", "v"})


class InvalidLinkError(ValueError):
    """The text is not a link to one YouTube video."""


def parse_video_id(link: str) -> str:
    """Return the video ID that all links to the same video share."""
    link = link.strip()
    try:
        parts = urlsplit(link if "://" in link else f"https://{link}")
        # netloc rather than hostname also rejects credentials and unusual ports.
        host = parts.netloc.lower()
        segments = [segment for segment in parts.path.split("/") if segment]
        query = parse_qs(parts.query)
    except ValueError as error:
        raise InvalidLinkError(link) from error

    candidates: list[str] = []
    if parts.scheme in ("http", "https"):
        if host in SHORT_HOSTS and len(segments) == 1:
            candidates = segments
        elif host in WATCH_HOSTS and segments == ["watch"]:
            candidates = query.get("v", [])
        elif host in WATCH_HOSTS and len(segments) == 2 and segments[0] in ID_PATHS:
            candidates = segments[1:]
    if len(candidates) != 1 or not VIDEO_ID.fullmatch(candidates[0]):
        raise InvalidLinkError(link)
    return candidates[0]
