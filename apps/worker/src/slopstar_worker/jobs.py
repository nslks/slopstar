"""Compose the preparation pipeline and expose it as an RQ job."""

import os
from pathlib import Path

from slopstar_api.database import open_database
from slopstar_api.library import PreparationJob, PreparationTracker
from slopstar_api.library.storage import SqlLibraryRepository
from slopstar_api.processing import (
    FailureReason,
    PreparationError,
    PreparationService,
    ReportProgress,
)


class RetrieveStage:
    """Fails on purpose until ADR 0011 is implemented, so no song is reported as ready."""

    name = "retrieve"

    def run(self, video_id: str, report: ReportProgress) -> None:
        raise PreparationError(FailureReason.UNSUPPORTED)


def build_service() -> PreparationService:
    engine = open_database(Path(os.environ["SLOPSTAR_DATA_DIR"]))
    return PreparationService(PreparationTracker(SqlLibraryRepository(engine)), [RetrieveStage()])


def prepare(video_id: str, job_id: str, retries: int) -> None:
    build_service().prepare(PreparationJob(video_id, job_id, retries))
