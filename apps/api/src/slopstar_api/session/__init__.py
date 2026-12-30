"""Ownership of the one active game session. Other contexts import from this package only."""

from slopstar_api.session._service import GameSession, SessionBusyError

__all__ = ["GameSession", "SessionBusyError"]
