"""Rules for sound preferences."""

from dataclasses import dataclass
from typing import Protocol


@dataclass(frozen=True, kw_only=True)
class SoundSettings:
    """Volumes in percent. Microphones are numbered inputs without player identity."""

    master: int = 100
    backing: int = 100
    vocals: int = 25
    microphone_1: int = 75
    microphone_2: int = 75
    microphone_3: int = 75
    microphone_4: int = 75
    effects: int = 50
    menu_music: int = 30
    effects_enabled: bool = True
    menu_music_enabled: bool = True

    def __post_init__(self) -> None:
        for name, value in vars(self).items():
            if not isinstance(value, bool) and not 0 <= value <= 100:
                raise ValueError(f"{name} lies between 0 and 100")


class SettingsRepository(Protocol):
    def load(self) -> SoundSettings:
        """Return the saved settings, or the defaults if none were saved."""

    def save(self, settings: SoundSettings) -> None: ...
