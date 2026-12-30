"""Run stages in order, retry temporary failures and recover interrupted jobs."""

import logging
from collections.abc import Callable, Sequence
from datetime import UTC, datetime, timedelta
from enum import StrEnum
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
    UNSUPPORTED = "unsupported"


class PreparationError(Exception):
    """A stage failed permanently."""

    def __init__(self, reason: FailureReason) -> None:
        super().__init__(reason.value)
        self.reason = reason


class TransientPreparationError(PreparationError):
    """A stage failed, but a later attempt may succeed."""


class SupersededError(Exception):
    """The entry was removed or belongs to a newer job."""


ReportProgress = Callable[[float], None]


class Stage(Protocol):
    @property
    def name(self) -> str: ...

    def run(self, video_id: str, report: ReportProgress) -> None:
        """Do the work or raise PreparationError. Report progress only if it is measurable."""


class ExecutionQueue(PreparationRequests, Protocol):
    def waiting(self) -> set[PreparationJob]: ...


def _now() -> datetime:
    return datetime.now(UTC)


class PreparationService:
    def __init__(
        self,
        tracker: PreparationTracker,
        stages: Sequence[Stage],
        now: Callable[[], datetime] = _now,
    ) -> None:
        if not stages:
            raise ValueError("Preparation needs at least one stage")
        self._tracker = tracker
        self._stages = stages
        self._now = now

    def prepare(self, job: PreparationJob) -> None:
        if self._tracker.claim(job, self._stages[0].name) is None:
            logger.info("Skipped an outdated job for %s", job.video_id)
            return
        try:
            for stage in self._stages:
                self._run(job, stage)
            self._tracker.finish(job)
        except SupersededError:
            logger.info("Stopped a superseded job for %s", job.video_id)
        except TransientPreparationError as error:
            self._retry(job, error.reason)
        except PreparationError as error:
            self._tracker.fail(job, error.reason)
        except Exception:
            logger.exception("Preparation of %s failed unexpectedly", job.video_id)
            self._tracker.fail(job, FailureReason.INTERNAL)

    def reconcile(self, queue: ExecutionQueue) -> None:
        """Recover lost work. Call only while no job is running."""
        for entry in self._tracker.unfinished():
            if entry.status is EntryStatus.PROCESSING:
                self._retry(job_of(entry), FailureReason.INTERRUPTED)
        waiting = queue.waiting()
        for entry in self._tracker.unfinished():
            due = entry.not_before is None or entry.not_before <= self._now()
            if due and job_of(entry) not in waiting:
                queue.request(job_of(entry))

    def _run(self, job: PreparationJob, stage: Stage) -> None:
        def report(progress: float | None = None) -> None:
            if not self._tracker.report(job, stage.name, progress):
                raise SupersededError

        report()
        stage.run(job.video_id, report)

    def _retry(self, job: PreparationJob, reason: FailureReason) -> None:
        if job.retries < len(RETRY_DELAYS):
            self._tracker.postpone(job, self._now() + RETRY_DELAYS[job.retries])
        else:
            self._tracker.fail(job, reason)
