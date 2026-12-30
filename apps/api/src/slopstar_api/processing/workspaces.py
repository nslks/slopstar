"""Keep unfinished files of each job in the temporary folder of the data root."""

import shutil
from collections.abc import Iterable
from pathlib import Path

from slopstar_api.library import PreparationJob


def _name(job: PreparationJob) -> str:
    # Automatic retries share the folder and can reuse completed files.
    return f"{job.video_id}_{job.job_id}"


class DirectoryWorkspaces:
    def __init__(self, data_dir: Path) -> None:
        self._root = data_dir / "temporary"

    def open(self, job: PreparationJob) -> Path:
        path = self._root / _name(job)
        path.mkdir(parents=True, exist_ok=True)
        return path

    def discard(self, job: PreparationJob) -> None:
        shutil.rmtree(self._root / _name(job), ignore_errors=True)

    def keep_only(self, jobs: Iterable[PreparationJob]) -> None:
        kept = {_name(job) for job in jobs}
        for path in self._root.iterdir() if self._root.is_dir() else ():
            if path.name not in kept:
                shutil.rmtree(path, ignore_errors=True)
