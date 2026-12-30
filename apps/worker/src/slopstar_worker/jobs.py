"""Compose the preparation pipeline and expose it as an RQ job."""

import os
from collections.abc import Sequence
from pathlib import Path

from slopstar_api.database import open_database
from slopstar_api.library import PreparationJob, PreparationTracker
from slopstar_api.library.storage import SqlLibraryRepository
from slopstar_api.processing import PreparationService, Stage
from slopstar_api.processing.song_files import SongFiles
from slopstar_api.processing.workspaces import DirectoryWorkspaces
from slopstar_worker.retrieve import RetrieveStage
from slopstar_worker.stages import AssembleStage, ModelStage
from slopstar_worker.ytdlp import YtDlpMediaSource


def build_stages(songs: SongFiles) -> Sequence[Stage]:
    return [
        RetrieveStage(YtDlpMediaSource()),
        ModelStage("separate"),
        ModelStage("transcribe"),
        ModelStage("pitch"),
        AssembleStage(songs),
    ]


def build_service() -> PreparationService:
    data_dir = Path(os.environ["SLOPSTAR_DATA_DIR"])
    tracker = PreparationTracker(SqlLibraryRepository(open_database(data_dir)))
    songs = SongFiles(data_dir)
    return PreparationService(tracker, build_stages(songs), DirectoryWorkspaces(data_dir), songs)


def prepare(video_id: str, job_id: str, retries: int) -> None:
    build_service().prepare(PreparationJob(video_id, job_id, retries))
