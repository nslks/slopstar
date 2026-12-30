import copy
import json
from pathlib import Path
from typing import Any

import pytest
from pydantic import ValidationError

from slopstar_api.processing.song import SongDocument

FIXTURES = json.loads(
    (Path(__file__).parents[3] / "packages/shared/fixtures/songs.json").read_text()
)


def test_writes_the_shared_valid_song_unchanged() -> None:
    valid = json.dumps(FIXTURES["valid"])
    song = SongDocument.model_validate_json(valid)
    assert json.loads(song.model_dump_json(by_alias=True)) == FIXTURES["valid"]


@pytest.mark.parametrize("case", FIXTURES["invalid"], ids=lambda case: case["name"])
def test_rejects_invalid_songs(case: dict[str, Any]) -> None:
    song = copy.deepcopy(FIXTURES["valid"])
    target = song
    for key in case["path"][:-1]:
        target = target[key]
    target[case["path"][-1]] = case["value"]
    with pytest.raises(ValidationError):
        SongDocument.model_validate_json(json.dumps(song))
