"""Invite phones and pass connection descriptions. See docs/adr/0015-phone-microphones.md."""

import secrets
from dataclasses import dataclass
from typing import Protocol

INVITATION_SECONDS = 600
# More than four seats, so that a full game can tell a phone so.
MAX_GUESTS = 8


class InvalidInvitationError(Exception):
    """The invitation expired or was replaced."""


class InvalidGuestError(Exception):
    """The phone was removed or never joined."""


class TooManyGuestsError(Exception):
    """Too many phones joined through this invitation."""


@dataclass(frozen=True)
class Offer:
    """A phone asks the game for a direct connection."""

    guest_id: str
    description: str


class Mailbox(Protocol):
    """Short-lived memory shared by the application and the page for phones."""

    def announce(self, address: str) -> None:
        """Tell the application for a short time where phones can open their page."""

    def address(self) -> str | None: ...

    def set_invitation(self, token: str | None, seconds: int) -> None:
        """Replace the invitation and count its guests from zero."""

    def invitation(self) -> str | None: ...

    def count_guest(self) -> int:
        """Return how many guests used the invitation, including this one."""

    def add_guest(self, guest_id: str, secret: str) -> None: ...

    def guest_secret(self, guest_id: str) -> str | None: ...

    def remove_guest(self, guest_id: str) -> None: ...

    def post_offer(self, offer: Offer) -> None: ...

    def take_offers(self) -> list[Offer]: ...

    def post_answer(self, guest_id: str, description: str) -> None: ...

    def take_answer(self, guest_id: str) -> str | None: ...


def _same(expected: str | None, given: str) -> bool:
    return expected is not None and secrets.compare_digest(expected.encode(), given.encode())


class PhoneLink:
    def __init__(self, mailbox: Mailbox) -> None:
        self._mailbox = mailbox

    # Used by the page on the shared screen

    def address(self) -> str | None:
        """Where phones can join, or None while the service for phones is not running."""
        return self._mailbox.address()

    def invite(self) -> str:
        """Create an invitation. An earlier one stops working."""
        token = secrets.token_urlsafe(16)
        self._mailbox.set_invitation(token, INVITATION_SECONDS)
        return token

    def withdraw(self) -> None:
        """End the invitation. Phones that joined stay connected."""
        self._mailbox.set_invitation(None, 0)

    def offers(self) -> list[Offer]:
        return self._mailbox.take_offers()

    def answer(self, guest_id: str, description: str) -> None:
        if self._mailbox.guest_secret(guest_id) is None:
            raise InvalidGuestError
        self._mailbox.post_answer(guest_id, description)

    def dismiss(self, guest_id: str) -> None:
        self._mailbox.remove_guest(guest_id)

    # Used by phones

    def join(self, token: str) -> tuple[str, str]:
        """Return the ID and the secret of a new guest."""
        if not _same(self._mailbox.invitation(), token):
            raise InvalidInvitationError
        if self._mailbox.count_guest() > MAX_GUESTS:
            raise TooManyGuestsError
        guest_id, secret = secrets.token_hex(8), secrets.token_urlsafe(16)
        self._mailbox.add_guest(guest_id, secret)
        return guest_id, secret

    def offer(self, guest_id: str, secret: str, description: str) -> None:
        self._authorize(guest_id, secret)
        self._mailbox.post_offer(Offer(guest_id, description))

    def take_answer(self, guest_id: str, secret: str) -> str | None:
        self._authorize(guest_id, secret)
        return self._mailbox.take_answer(guest_id)

    def _authorize(self, guest_id: str, secret: str) -> None:
        if not _same(self._mailbox.guest_secret(guest_id), secret):
            raise InvalidGuestError
