"""Run stages in order, retry temporary failures and recover interrupted jobs."""

import logging
from collections.abc import Callable, Iterable, Sequence
from dataclasses import dataclass
from datetime import UTC, datetime, timedelta
from enum import StrEnum
from pathlib import Path
from typing import Protocol

from slopstar_api.library import (
    EntryStatus,
    PreparationJob,
    PreparationRequests,
    PreparationTracker,
    job_of,
)

logger = logging.getLogger(__name__)

# Delay before each automatic retry. The number of delays is the retry limit.
RETRY_DELAYS = (timedelta(seconds=15), timedelta(minutes=1), timedelta(minutes=5))


class FailureReason(StrEnum):
    """Codes that the client translates into an explanation."""

    INTERNAL = "internal_error"
    INTERRUPTED = "interrupted"
    MODEL_UNAVAILABLE = "model_unavailable"
    NETWORK = "network_error"
    NO_VOCALS = "no_vocals"
    OUT_OF_MEMORY = "out_of_memory"
    SOURCE_TOO_LONG = "source_too_long"
    SOURCE_UNAVAILABLE = "source_unavailable"
    STORAGE_FULL = "storage_full"


class PreparationError(Exception):
    """A stage failed permanently."""

    def __init__(self, reason: FailureReason) -> None:
        super().__init__(reason.value)
        self.reason = reason


class TransientPreparationError(PreparationError):
    """A stage failed, but a later attempt may succeed."""


class SupersededError(Exception):
    """The entry was removed or belongs to a newer job."""


class ReportProgress(Protocol):
    def __call__(self, progress: float | None = None) -> None:
        """Record progress, if measurable. Raises SupersededError if the job must stop."""


@dataclass(frozen=True)
class StageContext:
    video_id: str
    workspace: Path
    report: ReportProgress


class Stage(Protocol):
    @property
    def name(self) -> str: ...

    def run(self, context: StageContext) -> None:
        """Do the work or raise PreparationError. Long stages report regularly."""


class Workspaces(Protocol):
    """Folders for the unfinished files of a job, shared by its automatic retries."""

    def open(self, job: PreparationJob) -> Path: ...

    def discard(self, job: PreparationJob) -> None: ...

    def keep_only(self, jobs: Iterable[PreparationJob]) -> None: ...


class PublishedSongs(Protocol):
    def keep_only(self, video_ids: Iterable[str]) -> None:
        """Delete the files of all other songs."""

    def duration_ms(self, video_id: str) -> int | None: ...


class ExecutionQueue(PreparationRequests, Protocol):
    def waiting(self) -> set[PreparationJob]: ...


def _now() -> datetime:
    return datetime.now(UTC)


class PreparationService:
    def __init__(
        self,
        tracker: PreparationTracker,
        stages: Sequence[Stage],
        workspaces: Workspaces,
        songs: PublishedSongs,
        now: Callable[[], datetime] = _now,
    ) -> None:
        if not stages:
            raise ValueError("Preparation needs at least one stage")
        self._tracker = tracker
        self._stages = stages
        self._workspaces = workspaces
        self._songs = songs
        self._now = now

    def prepare(self, job: PreparationJob) -> None:
        if self._tracker.claim(job, self._stages[0].name) is None:
            logger.info("Skipped an outdated job for %s", job.video_id)
            return
        try:
            workspace = self._workspaces.open(job)
            for stage in self._stages:
                self._run(job, stage, workspace)
            self._tracker.finish(job, self._songs.duration_ms(job.video_id))
        except SupersededError:
            logger.info("Stopped a superseded job for %s", job.video_id)
        except TransientPreparationError as error:
            if self._retry(job, error.reason):
                return
        except PreparationError as error:
            self._tracker.fail(job, error.reason)
        except Exception:
            logger.exception("Preparation of %s failed unexpectedly", job.video_id)
            self._tracker.fail(job, FailureReason.INTERNAL)
        self._workspaces.discard(job)

    def reconcile(self, queue: ExecutionQueue) -> None:
        """Recover lost work. Call only while no job is running."""
        for entry in self._tracker.unfinished():
            if entry.status is EntryStatus.PROCESSING:
                self._retry(job_of(entry), FailureReason.INTERRUPTED)
        unfinished = self._tracker.unfinished()
        self._workspaces.keep_only(job_of(entry) for entry in unfinished)
        self._songs.keep_only(self._tracker.video_ids())
        waiting = queue.waiting()
        for entry in unfinished:
            due = entry.not_before is None or entry.not_before <= self._now()
            if due and job_of(entry) not in waiting:
                queue.request(job_of(entry))

    def _run(self, job: PreparationJob, stage: Stage, workspace: Path) -> None:
        def report(progress: float | None = None) -> None:
            if not self._tracker.report(job, stage.name, progress):
                raise SupersededError

        report()
        stage.run(StageContext(job.video_id, workspace, report))

    def _retry(self, job: PreparationJob, reason: FailureReason) -> bool:
        if job.retries < len(RETRY_DELAYS):
            return self._tracker.postpone(job, self._now() + RETRY_DELAYS[job.retries])
        self._tracker.fail(job, reason)
        return False
