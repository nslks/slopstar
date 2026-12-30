"""HTTP interface of the library."""

from typing import Annotated, Any, Literal

from fastapi import APIRouter, HTTPException, Response
from fastapi.responses import StreamingResponse
from pydantic import AwareDatetime, BaseModel, ConfigDict, StringConstraints, TypeAdapter
from pydantic.alias_generators import to_camel

from slopstar_api.library import (
    EntryStatus,
    InvalidLinkError,
    LibraryEntry,
    LibraryService,
    NotFailedError,
    NowPlayingError,
    UnknownEntryError,
)
from slopstar_api.library.events import snapshots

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


class EntryNames(_Model):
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
    duration_ms: int | None


class Suggestion(_Model):
    title: str
    artist: str


class Preview(_Model):
    """Either the existing entry, a suggestion to correct, or neither."""

    video_id: str
    suggestion: Suggestion | None
    existing: Entry | None


class Problem(BaseModel):
    detail: Literal["invalid_link", "not_failed", "now_playing", "unknown_entry"]


INVALID_LINK: dict[int | str, dict[str, Any]] = {
    400: {"model": Problem, "description": "Not a link to one YouTube video"}
}
UNKNOWN_ENTRY: dict[int | str, dict[str, Any]] = {
    404: {"model": Problem, "description": "No such entry"}
}

NOT_FAILED: dict[int | str, dict[str, Any]] = {
    409: {"model": Problem, "description": "Only failed entries can be retried"}
}

NOW_PLAYING: dict[int | str, dict[str, Any]] = {
    409: {"model": Problem, "description": "The song is part of the current round"}
}


def _entry(entry: LibraryEntry) -> Entry:
    return Entry.model_validate(entry)


ENTRIES = TypeAdapter(list[Entry])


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

    @router.get(
        "/events",
        operation_id="watchEntries",
        response_class=StreamingResponse,
        responses={
            200: {
                "description": "Events named entries. Their data equals the listEntries response.",
                "content": {"text/event-stream": {"schema": {"type": "string"}}},
            }
        },
    )
    def watch() -> StreamingResponse:
        def render() -> str:
            return ENTRIES.dump_json(list_entries(), by_alias=True).decode()

        return StreamingResponse(
            snapshots(render),
            media_type="text/event-stream",
            headers={"Cache-Control": "no-store"},
        )

    @router.get("/entries/{video_id}", operation_id="readEntry", responses={**UNKNOWN_ENTRY})
    def read(video_id: str) -> Entry:
        entry = library.entry(video_id)
        if entry is None:
            raise HTTPException(404, "unknown_entry")
        return _entry(entry)

    @router.patch("/entries/{video_id}", operation_id="renameEntry", responses={**UNKNOWN_ENTRY})
    def rename(video_id: str, names: EntryNames) -> Entry:
        try:
            return _entry(library.rename(video_id, names.title, names.artist))
        except UnknownEntryError as error:
            raise HTTPException(404, "unknown_entry") from error

    @router.delete(
        "/entries/{video_id}",
        operation_id="deleteEntry",
        status_code=204,
        responses={**UNKNOWN_ENTRY, **NOW_PLAYING},
    )
    def remove(video_id: str) -> None:
        try:
            library.remove(video_id)
        except UnknownEntryError as error:
            raise HTTPException(404, "unknown_entry") from error
        except NowPlayingError as error:
            raise HTTPException(409, "now_playing") from error

    @router.post(
        "/entries/{video_id}/retry",
        operation_id="retryEntry",
        status_code=202,
        responses={**UNKNOWN_ENTRY, **NOT_FAILED},
    )
    def retry(video_id: str) -> Entry:
        try:
            return _entry(library.retry(video_id))
        except UnknownEntryError as error:
            raise HTTPException(404, "unknown_entry") from error
        except NotFailedError as error:
            raise HTTPException(409, "not_failed") from error

    return router
