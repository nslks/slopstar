"""Run one model in its own process, so its memory is free before the next one starts.

Usage: python -m slopstar_worker.models separate|transcribe|pitch FOLDER
"""

import json
import os
import subprocess
import sys
from collections.abc import Callable
from pathlib import Path
from typing import Any

import numpy as np
from numpy.typing import NDArray

SOURCE = "source.mp4"
VOCALS = "vocals.wav"
BACKING = "backing.wav"
WORDS = "words.json"
PITCH = "pitch.npz"
PROGRESS = "progress"

DOWNLOAD_FAILED = 3  # exit code

SEPARATOR = "htdemucs"
RECOGNIZER = "dropbox-dash/faster-whisper-large-v3-turbo"
RECOGNIZER_REVISION = "0a363e9161cbc7ed1431c9597a8ceaf0c4f78fcf"

VERSIONS = {
    "separate": {"name": f"demucs {SEPARATOR}", "version": "4.0.1"},
    "transcribe": {"name": RECOGNIZER, "version": RECOGNIZER_REVISION},
    "pitch": {"name": "swift-f0", "version": "0.3.0"},
}

# Models whose output a model reads.
INPUTS: dict[str, tuple[str, ...]] = {
    "separate": (),
    "transcribe": ("separate",),
    "pitch": ("separate",),
}


def _threads() -> int:
    # Leave room for a running game on the same computer.
    return max(1, (os.cpu_count() or 1) - 2)


def _decode(path: Path, channels: int, rate: int) -> NDArray[np.float32]:
    command = ["ffmpeg", "-v", "error", "-i", str(path), "-vn", "-ac", str(channels)]
    # Fill a late start or gaps, so sample zero is always the start of the video.
    command += ["-af", f"aresample={rate}:async=1:first_pts=0", "-f", "f32le", "-"]
    raw = subprocess.run(command, capture_output=True, check=True).stdout
    return np.frombuffer(raw, dtype=np.float32).reshape(-1, channels)


def _encode(path: Path, samples: NDArray[np.float32], rate: int) -> None:
    command = ["ffmpeg", "-v", "error", "-y", "-f", "f32le", "-ar", str(rate)]
    command += ["-ac", str(samples.shape[1]), "-i", "-", "-c:a", "pcm_s16le", str(path)]
    subprocess.run(command, input=samples.astype(np.float32).tobytes(), check=True)


def _load(load: Callable[[], Any]) -> Any:
    try:
        return load()
    except Exception as error:
        print(f"Model is unavailable: {error!r}", file=sys.stderr)
        sys.exit(DOWNLOAD_FAILED)


def separate(folder: Path) -> None:
    import torch
    from demucs.apply import apply_model
    from demucs.pretrained import get_model

    torch.set_num_threads(_threads())
    model = _load(lambda: get_model(SEPARATOR).eval())
    samples = _decode(folder / SOURCE, 2, model.samplerate)
    mix = torch.from_numpy(samples.T.copy())
    mean, scale = mix.mean(), mix.std() + 1e-8
    with torch.inference_mode():
        stems = apply_model(model, ((mix - mean) / scale)[None], shifts=0, split=True)[0]
    vocals = (stems[model.sources.index("vocals")] * scale + mean).numpy().T
    _encode(folder / VOCALS, vocals, model.samplerate)
    _encode(folder / BACKING, samples - vocals, model.samplerate)


def transcribe(folder: Path) -> None:
    from faster_whisper import WhisperModel

    def load(offline: bool) -> Any:
        return WhisperModel(
            RECOGNIZER,
            revision=RECOGNIZER_REVISION,
            device="cpu",
            compute_type="int8",
            cpu_threads=_threads(),
            local_files_only=offline,
        )

    try:
        model = load(offline=True)
    except Exception:  # not downloaded yet
        model = _load(lambda: load(offline=False))
    samples = _decode(folder / VOCALS, 1, 16_000)[:, 0]
    segments, info = model.transcribe(
        samples, word_timestamps=True, condition_on_previous_text=False
    )
    result = []
    for segment in segments:
        result.append([[word.word, word.start, word.end] for word in segment.words])
        (folder / PROGRESS).write_text(str(min(1, segment.end / info.duration)))
    (folder / WORDS).write_text(json.dumps({"language": info.language, "segments": result}))


def pitch(folder: Path) -> None:
    from swift_f0 import SwiftF0

    samples = _decode(folder / VOCALS, 1, 16_000)[:, 0]
    found = SwiftF0(threads=_threads()).detect(samples, 16_000)
    np.savez(
        folder / PITCH,
        frame_ms=1000 * float(np.median(np.diff(found.timestamps))),
        hertz=found.pitch_hz,
        confidence=found.confidence,
    )


if __name__ == "__main__":
    os.nice(10)
    {"separate": separate, "transcribe": transcribe, "pitch": pitch}[sys.argv[1]](Path(sys.argv[2]))
