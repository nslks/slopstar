"""HTTP interface of the library."""

from typing import Annotated, Any, Literal

from fastapi import APIRouter, HTTPException, Response
from pydantic import AwareDatetime, BaseModel, ConfigDict, StringConstraints
from pydantic.alias_generators import to_camel

from slopstar_api.library import EntryStatus, InvalidLinkError, LibraryEntry, LibraryService

Link = Annotated[str, StringConstraints(max_length=2000)]
Label = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=200)]


class _Model(BaseModel):
    model_config = ConfigDict(alias_generator=to_camel, validate_by_name=True, from_attributes=True)


class LinkRequest(_Model):
    url: Link


class NewEntry(_Model):
    url: Link
    title: Label
    artist: Label


class Entry(_Model):
    video_id: str
    title: str
    artist: str
    added_at: AwareDatetime
    status: EntryStatus
    stage: str | None
    progress: float | None
    error: str | None


class Suggestion(_Model):
    title: str
    artist: str


class Preview(_Model):
    """Either the existing entry, a suggestion to correct, or neither."""

    video_id: str
    suggestion: Suggestion | None
    existing: Entry | None


class Problem(BaseModel):
    detail: Literal["invalid_link", "unknown_entry"]


INVALID_LINK: dict[int | str, dict[str, Any]] = {
    400: {"model": Problem, "description": "Not a link to one YouTube video"}
}
UNKNOWN_ENTRY: dict[int | str, dict[str, Any]] = {
    404: {"model": Problem, "description": "No such entry"}
}


def _entry(entry: LibraryEntry) -> Entry:
    return Entry.model_validate(entry)


def create_router(library: LibraryService) -> APIRouter:
    router = APIRouter(prefix="/api/library", tags=["library"])

    @router.post("/preview", operation_id="previewLink", responses={**INVALID_LINK})
    def preview(request: LinkRequest) -> Preview:
        try:
            return Preview.model_validate(library.preview(request.url))
        except InvalidLinkError as error:
            raise HTTPException(400, "invalid_link") from error

    @router.post(
        "/entries",
        operation_id="addEntry",
        status_code=201,
        responses={200: {"model": Entry, "description": "Already in the library"}, **INVALID_LINK},
    )
    def add(request: NewEntry, response: Response) -> Entry:
        try:
            submission = library.submit(request.url, request.title, request.artist)
        except InvalidLinkError as error:
            raise HTTPException(400, "invalid_link") from error
        if not submission.created:
            response.status_code = 200
        return _entry(submission.entry)

    @router.get("/entries", operation_id="listEntries")
    def list_entries() -> list[Entry]:
        return [_entry(entry) for entry in library.entries()]

    @router.get("/entries/{video_id}", operation_id="readEntry", responses={**UNKNOWN_ENTRY})
    def read(video_id: str) -> Entry:
        entry = library.entry(video_id)
        if entry is None:
            raise HTTPException(404, "unknown_entry")
        return _entry(entry)

    return router
