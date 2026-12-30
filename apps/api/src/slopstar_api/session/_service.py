"""One tab controls the game. Its claim expires unless it is renewed."""

from collections.abc import Callable
from dataclasses import dataclass
from threading import Lock
from time import monotonic

LEASE_SECONDS = 15.0


class SessionBusyError(Exception):
    """Another tab controls the game."""


@dataclass(frozen=True)
class _Claim:
    client_id: str
    video_id: str | None
    expires: float


class GameSession:
    """Lives in memory. After a restart the first tab that asks takes over."""

    def __init__(self, now: Callable[[], float] = monotonic) -> None:
        self._now = now
        self._lock = Lock()
        self._claim: _Claim | None = None

    def claim(self, client_id: str, video_id: str | None) -> None:
        """Take or renew control and name the song in play, or raise SessionBusyError."""
        with self._lock:
            current = self._current()
            if current and current.client_id != client_id:
                raise SessionBusyError
            self._claim = _Claim(client_id, video_id, self._now() + LEASE_SECONDS)

    def release(self, client_id: str) -> None:
        """Give up control. Does nothing for a tab without control."""
        with self._lock:
            if self._claim and self._claim.client_id == client_id:
                self._claim = None

    def is_playing(self, video_id: str) -> bool:
        with self._lock:
            current = self._current()
            return current is not None and current.video_id == video_id

    def _current(self) -> _Claim | None:
        return self._claim if self._claim and self._claim.expires > self._now() else None
