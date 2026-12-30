"""HTTP interface of prepared songs."""

from typing import Any, Literal

from fastapi import APIRouter, HTTPException
from fastapi.responses import FileResponse
from pydantic import BaseModel

from slopstar_api.processing.song import SongDocument
from slopstar_api.processing.song_files import SongFiles


class SongProblem(BaseModel):
    detail: Literal["unknown_song"]


UNKNOWN: dict[int | str, dict[str, Any]] = {
    404: {"model": SongProblem, "description": "Not prepared or no such file"}
}


def create_router(songs: SongFiles) -> APIRouter:
    router = APIRouter(prefix="/api/songs", tags=["songs"])

    @router.get("/{video_id}", operation_id="readSong", responses={**UNKNOWN})
    def read(video_id: str) -> SongDocument:
        song = songs.read(video_id)
        if song is None:
            raise HTTPException(404, "unknown_song")
        return song

    @router.get(
        "/{video_id}/{name}",
        operation_id="readSongMedia",
        response_class=FileResponse,
        responses={**UNKNOWN},
    )
    def media(video_id: str, name: str) -> FileResponse:
        path = songs.media(video_id, name)
        if path is None:
            raise HTTPException(404, "unknown_song")
        return FileResponse(path)

    return router
