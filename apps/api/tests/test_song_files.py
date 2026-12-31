import json
from pathlib import Path

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient

from slopstar_api.processing.http import create_router
from slopstar_api.processing.song import SongDocument
from slopstar_api.processing.song_files import SongFiles

FIXTURES = Path(__file__).parents[3] / "packages/shared/fixtures/songs.json"
SONG = SongDocument.model_validate_json(json.dumps(json.loads(FIXTURES.read_text())["valid"]))
MEDIA = (SONG.media.video, SONG.media.backing, SONG.media.vocals)


def publish(songs: SongFiles, folder: Path, content: str) -> None:
    folder.mkdir()
    for name in MEDIA:
        (folder / name).write_text(content)
    songs.publish(SONG, folder)


def test_serves_a_published_song_with_seekable_media(tmp_path: Path) -> None:
    songs = SongFiles(tmp_path)
    publish(songs, tmp_path / "prepared", "0123456789")
    app = FastAPI()
    app.include_router(create_router(songs))
    client = TestClient(app)
    url = f"/api/songs/{SONG.video_id}"
    assert client.get(url).json() == SONG.model_dump(by_alias=True)
    part = client.get(f"{url}/video.mp4", headers={"Range": "bytes=2-4"})
    assert (part.status_code, part.text) == (206, "234")
    for missing in (
        f"{url}/cover.jpg",
        f"{url}/song.json",
        f"{url}/..%2F..%2Fslopstar.db",
        "/api/songs/bbbbbbbbbbb",
    ):
        assert client.get(missing).status_code == 404


def test_replaces_and_removes_songs(tmp_path: Path) -> None:
    songs = SongFiles(tmp_path)
    publish(songs, tmp_path / "one", "old")
    publish(songs, tmp_path / "two", "new")
    path = songs.media(SONG.video_id, "video.mp4")
    assert path
    assert path.read_text() == "new"
    songs.keep_only([SONG.video_id])
    assert songs.read(SONG.video_id) == SONG
    songs.keep_only([])
    assert songs.read(SONG.video_id) is None


def test_refuses_an_incomplete_song(tmp_path: Path) -> None:
    prepared = tmp_path / "prepared"
    prepared.mkdir()
    with pytest.raises(FileNotFoundError):
        SongFiles(tmp_path).publish(SONG, prepared)
    assert SongFiles(tmp_path).read(SONG.video_id) is None


@pytest.mark.parametrize("damage", ["", "{", '{"schemaVersion": 2}'])
def test_a_damaged_song_counts_as_missing(tmp_path: Path, damage: str) -> None:
    songs = SongFiles(tmp_path)
    publish(songs, tmp_path / "prepared", "0123456789")
    (tmp_path / "songs" / SONG.video_id / "song.json").write_text(damage)
    assert songs.read(SONG.video_id) is None
    assert songs.media(SONG.video_id, "video.mp4") is None
    assert songs.duration_ms(SONG.video_id) is None
