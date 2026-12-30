"""HTTP interface of the game session."""

from typing import Annotated, Any, Literal

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, ConfigDict, StringConstraints
from pydantic.alias_generators import to_camel

from slopstar_api.session import GameSession, SessionBusyError

ClientId = Annotated[str, StringConstraints(pattern=r"^[A-Za-z0-9-]{8,64}$")]
VideoId = Annotated[str, StringConstraints(pattern=r"^[A-Za-z0-9_-]{11}$")]


class _Model(BaseModel):
    model_config = ConfigDict(alias_generator=to_camel, validate_by_name=True)


class SessionClaim(_Model):
    client_id: ClientId
    video_id: VideoId | None


class SessionRelease(_Model):
    client_id: ClientId


class SessionProblem(BaseModel):
    detail: Literal["session_busy"]


BUSY: dict[int | str, dict[str, Any]] = {
    409: {"model": SessionProblem, "description": "Another tab controls the game"}
}


def create_router(session: GameSession) -> APIRouter:
    router = APIRouter(prefix="/api/session", tags=["session"])

    @router.put("", operation_id="claimSession", status_code=204, responses={**BUSY})
    def claim(request: SessionClaim) -> None:
        try:
            session.claim(request.client_id, request.video_id)
        except SessionBusyError as error:
            raise HTTPException(409, "session_busy") from error

    # Closing pages can only send POST requests reliably.
    @router.post("/release", operation_id="releaseSession", status_code=204)
    def release(request: SessionRelease) -> None:
        session.release(request.client_id)

    return router
