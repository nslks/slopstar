"""Stages that turn a retrieved video into a playable song."""

import json
import logging
import subprocess
import sys
from collections.abc import Mapping, Sequence
from pathlib import Path

import numpy as np

from slopstar_api.processing import (
    FailureReason,
    PreparationError,
    StageContext,
    TransientPreparationError,
)
from slopstar_api.processing.song import (
    Media,
    ModelReference,
    Provenance,
    SongDocument,
)
from slopstar_api.processing.song_files import COVER, SongFiles
from slopstar_worker import models
from slopstar_worker.charting import PitchTrack, Word, make_lines, make_notes

logger = logging.getLogger(__name__)

# Raise this when the same models would produce different songs.
PIPELINE_VERSION = 1
KILLED = -9


def run_watched(context: StageContext, command: Sequence[str]) -> int:
    """Run a command, pass on its progress and stop it when the job is superseded."""
    progress = context.workspace / models.PROGRESS
    progress.unlink(missing_ok=True)
    process = subprocess.Popen(command)
    try:
        while True:
            try:
                return process.wait(timeout=1)
            except subprocess.TimeoutExpired:
                text = progress.read_text() if progress.exists() else ""
                context.report(float(text) if text else None)
    finally:
        if process.poll() is None:
            process.kill()
            process.wait()


class ModelStage:
    """Run one model unless an earlier attempt completed it with the same models.

    The marker of a completed model names its version and those of the models before it. An
    update between two attempts therefore repeats this model and all that build on it.
    """

    def __init__(
        self, name: str, versions: Mapping[str, Mapping[str, str]] = models.VERSIONS
    ) -> None:
        self.name = name
        used = {stage: versions[stage] for stage in (*models.INPUTS[name], name)}
        self._fingerprint = json.dumps(used, sort_keys=True)
        self._command = [sys.executable, "-m", "slopstar_worker.models", name]

    def run(self, context: StageContext) -> None:
        done = context.workspace / f"{self.name}.done"
        if done.exists() and done.read_text() == self._fingerprint:
            return
        done.unlink(missing_ok=True)
        code = run_watched(context, [*self._command, str(context.workspace)])
        if code == models.DOWNLOAD_FAILED:
            raise TransientPreparationError(FailureReason.MODEL_UNAVAILABLE)
        if code == KILLED:
            # Other programs may have used the memory, so a later attempt can succeed.
            raise TransientPreparationError(FailureReason.OUT_OF_MEMORY)
        if code != 0:
            raise RuntimeError(f"Stage {self.name} exited with {code}")
        done.write_text(self._fingerprint)


def _duration_ms(path: Path) -> int:
    command = ["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0"]
    result = subprocess.run([*command, str(path)], capture_output=True, text=True, check=True)
    return int(float(result.stdout) * 1000)


def _write_cover(video: Path, cover: Path, duration_ms: int) -> None:
    """Pick a typical picture from the middle, because videos often start and end in black."""
    command = ["ffmpeg", "-v", "error", "-y", "-ss", f"{duration_ms / 3000:.3f}", "-i", str(video)]
    command += ["-vf", "thumbnail=50,scale=640:-2", "-frames:v", "1", "-q:v", "4", str(cover)]
    subprocess.run(command, check=True, timeout=120)


class AssembleStage:
    """Write lyrics, notes and media and publish them together."""

    name = "assemble"

    def __init__(self, songs: SongFiles) -> None:
        self._songs = songs

    def run(self, context: StageContext) -> None:
        folder = context.workspace
        prepared = folder / "song"
        prepared.mkdir(exist_ok=True)
        media = Media(video="video.mp4", backing="backing.m4a", vocals="vocals.m4a")
        command = ["ffmpeg", "-v", "error", "-y", "-i", str(folder / models.SOURCE)]
        command += ["-i", str(folder / models.BACKING), "-i", str(folder / models.VOCALS)]
        command += ["-map", "0:v:0", "-c", "copy", "-movflags", "+faststart"]
        command.append(str(prepared / media.video))
        for index, name in ((1, media.backing), (2, media.vocals)):
            command += ["-map", f"{index}:a", "-c:a", "aac", "-b:a", "192k"]
            command += ["-movflags", "+faststart", str(prepared / name)]
        if run_watched(context, command) != 0:
            raise RuntimeError("Media could not be written")
        document = self._document(context, prepared, media)
        _write_cover(prepared / media.video, prepared / COVER, document.duration_ms)
        self._songs.publish(document, prepared)

    def _document(self, context: StageContext, prepared: Path, media: Media) -> SongDocument:
        recognized = json.loads((context.workspace / models.WORDS).read_text())
        frames = np.load(context.workspace / models.PITCH)
        track = PitchTrack.from_hertz(
            float(frames["frame_ms"]), frames["hertz"], frames["confidence"]
        )
        duration_ms = _duration_ms(prepared / media.video)
        segments = [
            [Word(text, round(start * 1000), round(end * 1000)) for text, start, end in segment]
            for segment in recognized["segments"]
        ]
        lines = make_lines(segments, track, recognized["language"], duration_ms)
        notes = make_notes(lines, track)
        if not lines or not notes:
            raise PreparationError(FailureReason.NO_VOCALS)
        return SongDocument(
            schema_version=1,
            video_id=context.video_id,
            duration_ms=duration_ms,
            language=recognized["language"],
            lines=lines,
            notes=notes,
            media=media,
            provenance=Provenance(
                pipeline_version=PIPELINE_VERSION,
                models={
                    stage: ModelReference(**version) for stage, version in models.VERSIONS.items()
                },
            ),
        )
