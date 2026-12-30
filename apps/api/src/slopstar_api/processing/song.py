"""The prepared song document, version 1. See docs/contracts/song-format.md."""

from collections.abc import Sequence
from typing import Annotated, Literal, Protocol, Self

from pydantic import BaseModel, ConfigDict, Field, StringConstraints, model_validator
from pydantic.alias_generators import to_camel

SCHEMA_VERSION = 1

Milliseconds = Annotated[int, Field(ge=0)]
Name = Annotated[str, StringConstraints(pattern=r"\S")]
MediaFile = Annotated[str, StringConstraints(pattern=r"^[a-z]+\.(mp4|m4a)$")]


class _Model(BaseModel):
    model_config = ConfigDict(
        alias_generator=to_camel,
        allow_inf_nan=False,
        extra="forbid",
        frozen=True,
        strict=True,
        validate_by_name=True,
    )


class Syllable(_Model):
    """A sung text part. The first syllable of a new word starts with a space."""

    text: Name
    start_ms: Milliseconds
    end_ms: Milliseconds


class Line(_Model):
    syllables: Annotated[list[Syllable], Field(min_length=1)]


class Note(_Model):
    start_ms: Milliseconds
    end_ms: Milliseconds
    pitch: Annotated[int, Field(ge=0, le=127, description="MIDI note number, 69 is A4")]
    golden: bool


class Media(_Model):
    video: MediaFile
    backing: MediaFile
    vocals: MediaFile


class ModelReference(_Model):
    name: Name
    version: Name


class Provenance(_Model):
    pipeline_version: Annotated[int, Field(ge=1)]
    models: dict[str, ModelReference]


class _Interval(Protocol):
    @property
    def start_ms(self) -> int: ...

    @property
    def end_ms(self) -> int: ...


def _check_order(intervals: Sequence[_Interval], duration_ms: int, name: str) -> None:
    previous_end = 0
    for interval in intervals:
        if not previous_end <= interval.start_ms < interval.end_ms <= duration_ms:
            raise ValueError(f"{name} must be positive, ordered and within the song")
        previous_end = interval.end_ms


class SongDocument(_Model):
    schema_version: Literal[1]
    video_id: Annotated[str, StringConstraints(pattern=r"^[A-Za-z0-9_-]{11}$")]
    duration_ms: Annotated[int, Field(gt=0)]
    language: Annotated[str, StringConstraints(pattern=r"^[a-z]{2,3}$")]
    lines: Annotated[list[Line], Field(min_length=1)]
    notes: Annotated[list[Note], Field(min_length=1)]
    media: Media
    provenance: Provenance

    @model_validator(mode="after")
    def _intervals_are_consistent(self) -> Self:
        syllables = [syllable for line in self.lines for syllable in line.syllables]
        _check_order(syllables, self.duration_ms, "Syllables")
        _check_order(self.notes, self.duration_ms, "Notes")
        return self
