"""Fill a data folder with generated songs. They hold test tones and moving test pictures."""

import os
import shutil
import subprocess
import sys
from datetime import UTC, datetime, timedelta
from pathlib import Path

from slopstar_api.database import open_database, upgrade
from slopstar_api.library import EntryStatus, LibraryEntry
from slopstar_api.library.storage import SqlLibraryRepository
from slopstar_api.processing.song import SongDocument
from slopstar_api.processing.song_files import SongFiles

DURATION_MS = 12_000
APP_USER = 10001
# Tones of 900 ms with gaps of 300 ms. The sixth is golden.
PITCHES = (57, 60, 64, 62, 59, 65, 60, 57, 62)
NOTES = [
    {"startMs": 1000 + i * 1200, "endMs": 1900 + i * 1200, "pitch": pitch, "golden": i == 5}
    for i, pitch in enumerate(PITCHES)
]
WORDS = ["One", "two", "three", "four", "five", "six", "seven", "eight", "nine"]
# Long lines in several scripts. The song ends without singing.
LONG_LINES = (
    "Donaudampfschifffahrtsgesellschaftskapitänsmützenabzeichenverleihungszeremonie",
    "Ça commençait à être très élégant, señorita, où êtes-vous passée aujourd'hui",
    "素晴らしい世界の歌をみんなで一緒に歌いましょう今夜は朝まで踊り続けよう",
)
SONGS = [
    ("scalescale1", "Test Scale", "The Oscillators", True),
    (
        "longtitle-2",
        "Ein außergewöhnlich langer Songtitel, der auf keiner Kachel vollständig Platz findet"
        " (Extended Anniversary Version)",
        "Die Donaudampfschifffahrtsgesellschaftskapelle featuring The Synthetic Philharmonics",
        True,
    ),
    ("nocover---3", "No Picture", "Älpha Band", False),
]


def ffmpeg(*arguments: str) -> None:
    subprocess.run(["ffmpeg", "-v", "error", "-y", *arguments], check=True)


def lines(video_id: str) -> list[dict[str, object]]:
    if video_id == "longtitle-2":
        return [
            {"syllables": [{"text": f" {text}", "startMs": first, "endMs": first + 2400}]}
            for first, text in zip((1000, 3500, 6000), LONG_LINES, strict=True)
        ]
    syllables = [
        {"text": f" {word}", "startMs": note["startMs"], "endMs": note["endMs"]}
        for word, note in zip(WORDS, NOTES, strict=True)
    ]
    return [{"syllables": syllables[i : i + 3]} for i in range(0, 9, 3)]


def document(video_id: str) -> SongDocument:
    return SongDocument.model_validate(
        {
            "schemaVersion": 1,
            "videoId": video_id,
            "durationMs": DURATION_MS,
            "language": "en",
            "lines": lines(video_id),
            "notes": NOTES,
            "media": {"video": "video.mp4", "backing": "backing.m4a", "vocals": "vocals.m4a"},
            "provenance": {
                "pipelineVersion": 1,
                "models": {"separate": {"name": "synthetic", "version": "1"}},
            },
        }
    )


def write_media(folder: Path) -> None:
    seconds = str(DURATION_MS / 1000)
    folder.mkdir(parents=True)
    melody = "+".join(
        f"between(t,{note['startMs'] / 1000},{note['endMs'] / 1000})"
        f"*sin(2*PI*t*{440 * 2 ** ((note['pitch'] - 69) / 12):.3f})"
        for note in NOTES
    )
    # Free codecs, because the test browsers lack the patented ones.
    opus = ("-ac", "2", "-c:a", "libopus", "-b:a", "64k", "-f", "mp4")
    ffmpeg(
        *("-f", "lavfi", "-i", f"testsrc2=s=640x360:r=25:d={seconds}"),
        *("-c:v", "libvpx-vp9", "-b:v", "400k", "-deadline", "realtime", "-cpu-used", "8"),
        *("-pix_fmt", "yuv420p", "-movflags", "+faststart", str(folder / "video.mp4")),
    )
    ffmpeg(
        *("-f", "lavfi", "-i", f"sine=f=110:r=48000:d={seconds}", *opus),
        str(folder / "backing.m4a"),
    )
    ffmpeg(
        *("-f", "lavfi", "-i", f"aevalsrc='0.4*({melody})':s=48000:d={seconds}", *opus),
        str(folder / "vocals.m4a"),
    )
    ffmpeg("-ss", "3", "-i", str(folder / "video.mp4"), "-frames:v", "1", str(folder / "cover.jpg"))


def seed(data_dir: Path) -> None:
    engine = open_database(data_dir)
    upgrade(engine)
    library = SqlLibraryRepository(engine)
    files = SongFiles(data_dir)
    template = data_dir / "template"
    write_media(template)
    added = datetime(2026, 1, 1, tzinfo=UTC)
    for index, (video_id, title, artist, cover) in enumerate(SONGS):
        prepared = data_dir / "prepared"
        shutil.copytree(template, prepared)
        if not cover:
            (prepared / "cover.jpg").unlink()
        files.publish(document(video_id), prepared)
        library.add(
            LibraryEntry(
                video_id=video_id,
                title=title,
                artist=artist,
                added_at=added - timedelta(days=index),
                job_id=f"job{index}",
                status=EntryStatus.READY,
            )
        )
    library.add(
        LibraryEntry(
            video_id="failed----4",
            title="Broken Download",
            artist="The Timeouts",
            added_at=added - timedelta(days=9),
            job_id="job9",
            status=EntryStatus.FAILED,
            error="network_error",
        )
    )
    shutil.rmtree(template)
    engine.dispose()
    if os.getuid() == 0:
        for path in (data_dir, *data_dir.rglob("*")):
            os.chown(path, APP_USER, APP_USER)


if __name__ == "__main__":
    seed(Path(sys.argv[1]))
