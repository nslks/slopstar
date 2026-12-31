"""Phones as microphones. The application only introduces both browsers to each other."""

from slopstar_api.phones._service import (
    INVITATION_SECONDS,
    InvalidGuestError,
    InvalidInvitationError,
    Mailbox,
    Offer,
    PhoneLink,
    TooManyGuestsError,
)

__all__ = [
    "INVITATION_SECONDS",
    "InvalidGuestError",
    "InvalidInvitationError",
    "Mailbox",
    "Offer",
    "PhoneLink",
    "TooManyGuestsError",
]
