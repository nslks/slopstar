"""Fetch the video of a song as described in ADR 0011."""

import shutil
from pathlib import Path
from typing import Protocol

from slopstar_api.processing import FailureReason, PreparationError, StageContext

SOURCE_FILE = "source.mp4"
# Enough for the longest video, its uncompressed sound and the first download of the models.
REQUIRED_BYTES = 6 * 1024**3


class MediaSource(Protocol):
    def fetch(self, context: StageContext, target: Path) -> None:
        """Write a playable video with sound to target or raise PreparationError."""


class RetrieveStage:
    name = "retrieve"

    def __init__(self, source: MediaSource, required_bytes: int = REQUIRED_BYTES) -> None:
        self._source = source
        self._required_bytes = required_bytes

    def run(self, context: StageContext) -> None:
        target = context.workspace / SOURCE_FILE
        if target.exists():  # completed before an interruption
            return
        if shutil.disk_usage(context.workspace).free < self._required_bytes:
            raise PreparationError(FailureReason.STORAGE_FULL)
        partial = context.workspace / "retrieve"
        partial.mkdir(exist_ok=True)
        result = partial / SOURCE_FILE
        self._source.fetch(context, result)
        result.rename(target)
