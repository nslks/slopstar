"""Stages with generated media. The models themselves need the worker image."""

import json
import subprocess
import sys
from pathlib import Path

import numpy as np
import pytest

from slopstar_api.processing import (
    PreparationError,
    StageContext,
    SupersededError,
    TransientPreparationError,
)
from slopstar_api.processing.song_files import SongFiles
from slopstar_worker import models
from slopstar_worker.stages import AssembleStage, ModelStage, run_watched

VIDEO = "abcdefghi-_"


def context(folder: Path, superseded: bool = False) -> StageContext:
    def report(progress: float | None = None) -> None:
        if superseded:
            raise SupersededError

    return StageContext(VIDEO, folder, report)


@pytest.fixture
def workspace(tmp_path: Path) -> Path:
    folder = tmp_path / "job"
    folder.mkdir()
    source = ["-f", "lavfi", "-i", "testsrc=size=320x180:rate=10:duration=2"]
    tone = ["-f", "lavfi", "-i", "sine=frequency=440:duration=2"]
    for arguments in (
        [*source, *tone, "-c:v", "libx264", "-c:a", "aac", str(folder / models.SOURCE)],
        [*tone, str(folder / models.VOCALS)],
        [*tone, str(folder / models.BACKING)],
    ):
        subprocess.run(["ffmpeg", "-v", "error", *arguments], check=True, timeout=60)
    words = [[[" Hello", 0.1, 0.9], [" you", 1.0, 1.8]]]
    (folder / models.WORDS).write_text(json.dumps({"language": "en", "segments": words}))
    write_pitch(folder, confidence=0.9)
    return folder


def write_pitch(folder: Path, confidence: float) -> None:
    np.savez(
        folder / models.PITCH,
        frame_ms=16.0,
        hertz=np.full(125, 440.0),
        confidence=np.full(125, confidence),
    )


def streams(path: Path) -> str:
    command = ["ffprobe", "-v", "error", "-show_entries", "stream=codec_name", "-of", "csv=p=0"]
    return subprocess.run([*command, str(path)], capture_output=True, text=True).stdout.strip()


def test_publishes_a_complete_song(workspace: Path, tmp_path: Path) -> None:
    songs = SongFiles(tmp_path)
    AssembleStage(songs).run(context(workspace))
    song = songs.read(VIDEO)
    assert song
    assert 1900 <= song.duration_ms <= 2100
    assert "".join(s.text for line in song.lines for s in line.syllables) == " Hello you"
    assert {note.pitch for note in song.notes} == {69}
    found = {}
    for name in (song.media.video, song.media.backing, song.media.vocals):
        path = songs.media(VIDEO, name)
        assert path
        found[name] = streams(path)
    cover = songs.media(VIDEO, "cover.jpg")
    assert cover
    assert streams(cover) == "mjpeg"
    assert found == {"video.mp4": "h264", "backing.m4a": "aac", "vocals.m4a": "aac"}


def test_publishing_again_after_an_interruption_works(workspace: Path, tmp_path: Path) -> None:
    songs = SongFiles(tmp_path)
    AssembleStage(songs).run(context(workspace))
    first = songs.read(VIDEO)
    # The worker stopped before the entry became ready, or halfway through a replacement.
    (tmp_path / "songs" / VIDEO).rename(tmp_path / "songs" / f".{VIDEO}")
    assert songs.read(VIDEO) is None
    AssembleStage(songs).run(context(workspace))
    assert songs.read(VIDEO) == first
    assert [path.name for path in (tmp_path / "songs").iterdir()] == [VIDEO]


def test_a_song_without_singing_is_not_published(workspace: Path, tmp_path: Path) -> None:
    write_pitch(workspace, confidence=0.1)
    with pytest.raises(PreparationError) as caught:
        AssembleStage(SongFiles(tmp_path)).run(context(workspace))
    assert caught.value.reason == "no_vocals"
    assert SongFiles(tmp_path).read(VIDEO) is None


def stage_running(code: str) -> ModelStage:
    stage = ModelStage("pitch")
    stage._command = [sys.executable, "-c", code]
    return stage


@pytest.mark.parametrize(
    ("code", "reason"),
    [
        (f"raise SystemExit({models.DOWNLOAD_FAILED})", "model_unavailable"),
        ("import os; os.kill(os.getpid(), 9)", "out_of_memory"),
    ],
)
def test_retries_model_failures_that_can_pass(tmp_path: Path, code: str, reason: str) -> None:
    with pytest.raises(TransientPreparationError) as caught:
        stage_running(code).run(context(tmp_path))
    assert caught.value.reason == reason


def test_runs_a_completed_model_only_once(tmp_path: Path) -> None:
    with pytest.raises(RuntimeError):
        stage_running("raise SystemExit(1)").run(context(tmp_path))
    stage_running("").run(context(tmp_path))
    stage_running("raise SystemExit(1)").run(context(tmp_path))


def test_a_changed_model_repeats_itself_and_its_followers_only(tmp_path: Path) -> None:
    runs = tmp_path / "runs"
    stamp = {"name": "model", "version": "1"}
    old = {"separate": stamp, "transcribe": stamp, "pitch": stamp}

    def prepare(versions: dict[str, dict[str, str]]) -> list[str]:
        runs.write_text("")
        for name in old:
            stage = ModelStage(name, versions)
            code = f"open({str(runs)!r}, 'a').write({name!r} + ' ')"
            stage._command = [sys.executable, "-c", code]
            stage.run(context(tmp_path))
        return runs.read_text().split()

    new = {"name": "model", "version": "2"}
    assert prepare(old) == ["separate", "transcribe", "pitch"]
    assert prepare(old) == []
    assert prepare({**old, "transcribe": new}) == ["transcribe"]
    assert prepare({**old, "separate": new}) == ["separate", "transcribe", "pitch"]


def test_stops_the_model_when_the_entry_is_removed(tmp_path: Path) -> None:
    marker = tmp_path / "finished"
    code = f"import time; time.sleep(3); open({str(marker)!r}, 'w')"
    with pytest.raises(SupersededError):
        run_watched(context(tmp_path, superseded=True), [sys.executable, "-c", code])
    assert not marker.exists()


def test_passes_on_progress(tmp_path: Path) -> None:
    seen: list[float | None] = []

    def report(progress: float | None = None) -> None:
        seen.append(progress)

    code = f"import time; open({str(tmp_path / 'progress')!r}, 'w').write('0.5'); time.sleep(1.5)"
    run_watched(StageContext(VIDEO, tmp_path, report), [sys.executable, "-c", code])
    assert seen == [0.5]
