"""Compose the preparation pipeline and expose it as an RQ job."""

import os
from collections.abc import Sequence
from pathlib import Path

from slopstar_api.database import open_database
from slopstar_api.library import PreparationJob, PreparationTracker
from slopstar_api.library.storage import SqlLibraryRepository
from slopstar_api.processing import (
    FailureReason,
    PreparationError,
    PreparationService,
    Stage,
    StageContext,
)
from slopstar_api.processing.workspaces import DirectoryWorkspaces
from slopstar_worker.retrieve import RetrieveStage
from slopstar_worker.ytdlp import YtDlpMediaSource


class SeparateStage:
    """Fails on purpose until separation exists, so no song is reported as ready."""

    name = "separate"

    def run(self, context: StageContext) -> None:
        raise PreparationError(FailureReason.UNSUPPORTED)


def build_stages() -> Sequence[Stage]:
    return [RetrieveStage(YtDlpMediaSource()), SeparateStage()]


def build_service() -> PreparationService:
    data_dir = Path(os.environ["SLOPSTAR_DATA_DIR"])
    tracker = PreparationTracker(SqlLibraryRepository(open_database(data_dir)))
    return PreparationService(tracker, build_stages(), DirectoryWorkspaces(data_dir))


def prepare(video_id: str, job_id: str, retries: int) -> None:
    build_service().prepare(PreparationJob(video_id, job_id, retries))
