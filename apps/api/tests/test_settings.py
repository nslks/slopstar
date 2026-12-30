from collections.abc import Callable

import pytest
from fastapi.testclient import TestClient

Connect = Callable[..., TestClient]

DEFAULTS = {
    "master": 100,
    "backing": 100,
    "vocals": 25,
    "microphone1": 75,
    "microphone2": 75,
    "microphone3": 75,
    "microphone4": 75,
    "effects": 50,
    "menuMusic": 30,
    "effectsEnabled": True,
    "menuMusicEnabled": True,
}


def test_starts_with_the_specified_volumes(connect_services: Connect) -> None:
    assert connect_services().get("/api/settings/sound").json() == DEFAULTS


def test_changes_survive_a_restart(connect_services: Connect) -> None:
    changed = {**DEFAULTS, "master": 0, "vocals": 100, "menuMusicEnabled": False}
    assert connect_services().put("/api/settings/sound", json=changed).json() == changed
    assert connect_services().get("/api/settings/sound").json() == changed


@pytest.mark.parametrize(
    "change",
    [{"master": 101}, {"master": -1}, {"master": 1.5}, {"master": "50"}, {"player": "Ada"}],
)
def test_rejects_invalid_preferences(connect_services: Connect, change: dict[str, object]) -> None:
    client = connect_services()
    assert client.put("/api/settings/sound", json={**DEFAULTS, **change}).status_code == 422
    assert client.get("/api/settings/sound").json() == DEFAULTS
