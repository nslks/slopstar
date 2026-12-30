"""Track the preparation of entries. Every change names the job it belongs to."""

from dataclasses import dataclass, replace
from datetime import datetime
from typing import Protocol

from slopstar_api.library._domain import EntryStatus, LibraryEntry, LibraryRepository


@dataclass(frozen=True)
class PreparationJob:
    """One execution. A new job ID replaces all earlier jobs of the entry."""

    video_id: str
    job_id: str
    retries: int


class PreparationRequests(Protocol):
    def request(self, job: PreparationJob) -> None:
        """Ask for an execution soon. May do nothing, because lost requests are repeated."""


def job_of(entry: LibraryEntry) -> PreparationJob:
    return PreparationJob(entry.video_id, entry.job_id, entry.retries)


class PreparationTracker:
    """Changes entries only while they still wait for or run the given job."""

    def __init__(self, repository: LibraryRepository) -> None:
        self._repository = repository

    def unfinished(self) -> list[LibraryEntry]:
        waiting = (EntryStatus.QUEUED, EntryStatus.PROCESSING)
        return [entry for entry in self._repository.list() if entry.status in waiting]

    def video_ids(self) -> set[str]:
        return {entry.video_id for entry in self._repository.list()}

    def claim(self, job: PreparationJob, stage: str) -> LibraryEntry | None:
        """Start a queued job. Duplicate, superseded and removed jobs return None."""
        entry = self._current(job, EntryStatus.QUEUED)
        if entry is None:
            return None
        claimed = replace(
            entry, status=EntryStatus.PROCESSING, stage=stage, progress=None, not_before=None
        )
        return claimed if self._repository.advance(entry, claimed) else None

    def report(self, job: PreparationJob, stage: str, progress: float | None = None) -> bool:
        """Record the running stage. False means the job must stop."""
        entry = self._current(job, EntryStatus.PROCESSING)
        return entry is not None and self._repository.advance(
            entry, replace(entry, stage=stage, progress=progress)
        )

    def finish(self, job: PreparationJob, duration_ms: int | None) -> bool:
        return self._leave(job, status=EntryStatus.READY, duration_ms=duration_ms)

    def fail(self, job: PreparationJob, error: str) -> bool:
        return self._leave(job, status=EntryStatus.FAILED, error=error)

    def postpone(self, job: PreparationJob, until: datetime) -> bool:
        """Queue the job again and count one retry."""
        return self._leave(
            job, status=EntryStatus.QUEUED, retries=job.retries + 1, not_before=until
        )

    def _leave(self, job: PreparationJob, **changes: object) -> bool:
        entry = self._current(job, EntryStatus.PROCESSING)
        if entry is None:
            return False
        changed = replace(entry, **{"stage": None, "progress": None, **changes})  # type: ignore[arg-type]
        return self._repository.advance(entry, changed)

    def _current(self, job: PreparationJob, status: EntryStatus) -> LibraryEntry | None:
        entry = self._repository.get(job.video_id)
        return entry if entry and entry.status is status and job_of(entry) == job else None
