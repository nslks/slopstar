"""SQLite storage for sound preferences."""

import logging
from dataclasses import asdict, fields

from sqlalchemy import Engine
from sqlalchemy.orm import Mapped, Session, mapped_column

from slopstar_api.database import Base
from slopstar_api.settings._domain import SoundSettings

logger = logging.getLogger(__name__)

ONLY_ROW = 1


class SoundSettingsRow(Base):
    __tablename__ = "sound_settings"

    id: Mapped[int] = mapped_column(primary_key=True)
    master: Mapped[int]
    backing: Mapped[int]
    vocals: Mapped[int]
    microphone_1: Mapped[int]
    microphone_2: Mapped[int]
    microphone_3: Mapped[int]
    microphone_4: Mapped[int]
    effects: Mapped[int]
    menu_music: Mapped[int]
    effects_enabled: Mapped[bool]
    menu_music_enabled: Mapped[bool]


class SqlSettingsRepository:
    def __init__(self, engine: Engine) -> None:
        self._engine = engine

    def load(self) -> SoundSettings:
        try:
            with Session(self._engine) as session:
                row = session.get(SoundSettingsRow, ONLY_ROW)
                if row is None:
                    return SoundSettings()
                names = (field.name for field in fields(SoundSettings))
                return SoundSettings(**{name: getattr(row, name) for name in names})
        except (TypeError, ValueError):
            # Damaged preferences must not keep anyone from playing. Saving repairs them.
            logger.warning("Ignored damaged sound preferences")
            return SoundSettings()

    def save(self, settings: SoundSettings) -> None:
        with Session(self._engine) as session, session.begin():
            session.merge(SoundSettingsRow(id=ONLY_ROW, **asdict(settings)))
