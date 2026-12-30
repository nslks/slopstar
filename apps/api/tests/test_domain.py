from datetime import UTC, datetime
from typing import Any

import pytest

from slopstar_api.library import EntryStatus, LibraryEntry
from slopstar_api.settings import SoundSettings

VALID: dict[str, Any] = {
    "video_id": "abcdefghi-_",
    "title": "Title",
    "artist": "Artist",
    "added_at": datetime(2026, 12, 30, tzinfo=UTC),
    "job_id": "job",
}


@pytest.mark.parametrize(
    "change",
    [
        {"video_id": "too-short"},
        {"video_id": "abcdefghijk\n"},
        {"added_at": datetime(2026, 12, 30)},
        {"status": EntryStatus.PROCESSING},
        {"stage": "separate"},
        {"progress": 0.5},
        {"status": EntryStatus.PROCESSING, "stage": "separate", "progress": 1.1},
        {"status": EntryStatus.PROCESSING, "stage": "separate", "progress": float("nan")},
        {"status": EntryStatus.FAILED},
        {"status": EntryStatus.READY, "not_before": datetime(2026, 12, 30, tzinfo=UTC)},
        {"status": EntryStatus.READY, "error": "No signal"},
    ],
)
def test_rejects_contradictory_entries(change: dict[str, Any]) -> None:
    with pytest.raises(ValueError):
        LibraryEntry(**(VALID | change))


def test_sound_defaults_match_the_specification() -> None:
    settings = SoundSettings()
    assert (settings.master, settings.backing, settings.vocals) == (100, 100, 25)
    assert (settings.microphone_1, settings.microphone_4) == (75, 75)
    assert (settings.effects, settings.menu_music) == (50, 30)
    assert settings.effects_enabled and settings.menu_music_enabled


@pytest.mark.parametrize("value", [-1, 101])
def test_rejects_volumes_out_of_range(value: int) -> None:
    with pytest.raises(ValueError, match="master"):
        SoundSettings(master=value)
