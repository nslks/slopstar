"""HTTP interface of the sound preferences."""

from typing import Annotated

from fastapi import APIRouter
from pydantic import BaseModel, ConfigDict, Field
from pydantic.alias_generators import to_camel

from slopstar_api.settings import SettingsRepository, SoundSettings

Percent = Annotated[int, Field(ge=0, le=100)]


class Sound(BaseModel):
    """Volumes in percent."""

    model_config = ConfigDict(
        alias_generator=to_camel,
        extra="forbid",
        from_attributes=True,
        strict=True,
        validate_by_name=True,
    )

    master: Percent
    backing: Percent
    vocals: Percent
    microphone_1: Percent
    microphone_2: Percent
    microphone_3: Percent
    microphone_4: Percent
    effects: Percent
    menu_music: Percent
    effects_enabled: bool
    menu_music_enabled: bool


def create_router(settings: SettingsRepository) -> APIRouter:
    router = APIRouter(prefix="/api/settings", tags=["settings"])

    @router.get("/sound", operation_id="readSound")
    def read() -> Sound:
        return Sound.model_validate(settings.load())

    @router.put("/sound", operation_id="saveSound")
    def save(sound: Sound) -> Sound:
        settings.save(SoundSettings(**sound.model_dump()))
        return sound

    return router
