"""Fetch the video of a song as described in ADR 0011."""

from pathlib import Path
from typing import Protocol

from slopstar_api.processing import StageContext

SOURCE_FILE = "source.mp4"


class MediaSource(Protocol):
    def fetch(self, context: StageContext, target: Path) -> None:
        """Write a playable video with sound to target or raise PreparationError."""


class RetrieveStage:
    name = "retrieve"

    def __init__(self, source: MediaSource) -> None:
        self._source = source

    def run(self, context: StageContext) -> None:
        target = context.workspace / SOURCE_FILE
        if target.exists():  # completed before an interruption
            return
        partial = context.workspace / "retrieve"
        partial.mkdir(exist_ok=True)
        result = partial / SOURCE_FILE
        self._source.fetch(context, result)
        result.rename(target)
