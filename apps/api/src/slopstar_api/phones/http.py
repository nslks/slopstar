"""HTTP interfaces for the shared screen and, on a separate server, for phones."""

from typing import Annotated, Literal

import segno
from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, ConfigDict, Field
from pydantic.alias_generators import to_camel

from slopstar_api.phones import (
    INVITATION_SECONDS,
    InvalidGuestError,
    InvalidInvitationError,
    PhoneLink,
    TooManyGuestsError,
)

Description = Annotated[str, Field(min_length=1, max_length=20_000)]
Secret = Annotated[str, Field(max_length=100)]


class _Model(BaseModel):
    model_config = ConfigDict(alias_generator=to_camel, extra="forbid", validate_by_name=True)


class PhoneAccess(_Model):
    """Whether the optional service for phones is running."""

    available: bool


class Invitation(_Model):
    url: str
    qr_code: Annotated[str, Field(description="Picture of the URL as a data URI")]
    seconds: int


class PhoneOffer(_Model):
    guest_id: str
    description: str


class PhoneAnswer(_Model):
    description: Description


class PhoneProblem(_Model):
    detail: Literal["phones_unavailable", "invalid_guest"]


def create_router(link: PhoneLink) -> APIRouter:
    router = APIRouter(prefix="/api/phones", tags=["phones"])

    @router.get("", operation_id="readPhoneAccess")
    def access() -> PhoneAccess:
        return PhoneAccess(available=link.address() is not None)

    @router.post(
        "/invitation", operation_id="invitePhones", responses={503: {"model": PhoneProblem}}
    )
    def invite() -> Invitation:
        address = link.address()
        if address is None:
            raise HTTPException(503, "phones_unavailable")
        # Browsers never send the part after the hash, so the token stays out of logs.
        url = f"{address}/#{link.invite()}"
        picture = segno.make(url, error="m").svg_data_uri(scale=8, border=3, light="white")
        return Invitation(url=url, qr_code=picture, seconds=INVITATION_SECONDS)

    @router.delete("/invitation", operation_id="withdrawInvitation", status_code=204)
    def withdraw() -> None:
        link.withdraw()

    @router.post("/offers/take", operation_id="takePhoneOffers")
    def offers() -> list[PhoneOffer]:
        """Return new offers once."""
        return [
            PhoneOffer(guest_id=offer.guest_id, description=offer.description)
            for offer in link.offers()
        ]

    @router.put(
        "/guests/{guest_id}/answer",
        operation_id="answerPhone",
        status_code=204,
        responses={404: {"model": PhoneProblem}},
    )
    def answer(guest_id: str, answer: PhoneAnswer) -> None:
        try:
            link.answer(guest_id, answer.description)
        except InvalidGuestError as error:
            raise HTTPException(404, "invalid_guest") from error

    @router.delete("/guests/{guest_id}", operation_id="dismissPhone", status_code=204)
    def dismiss(guest_id: str) -> None:
        link.dismiss(guest_id)

    return router


class Join(_Model):
    token: Secret


class Guest(_Model):
    guest_id: Annotated[str, Field(pattern=r"^[0-9a-f]{16}$")]
    secret: Secret


class GuestOffer(Guest):
    description: Description


class GuestAnswer(_Model):
    description: str | None


def create_guest_router(link: PhoneLink) -> APIRouter:
    """Everything that phones can reach. It offers no songs, settings or names."""
    router = APIRouter(prefix="/guest")

    @router.post("/join")
    def join(request: Join) -> Guest:
        try:
            guest_id, secret = link.join(request.token)
        except InvalidInvitationError as error:
            raise HTTPException(403, "invalid_invitation") from error
        except TooManyGuestsError as error:
            raise HTTPException(409, "too_many_guests") from error
        return Guest(guest_id=guest_id, secret=secret)

    @router.post("/offer", status_code=204)
    def offer(request: GuestOffer) -> None:
        try:
            link.offer(request.guest_id, request.secret, request.description)
        except InvalidGuestError as error:
            raise HTTPException(403, "invalid_guest") from error

    @router.post("/answer")
    def answer(request: Guest) -> GuestAnswer:
        try:
            description = link.take_answer(request.guest_id, request.secret)
        except InvalidGuestError as error:
            raise HTTPException(403, "invalid_guest") from error
        return GuestAnswer(description=description)

    return router
