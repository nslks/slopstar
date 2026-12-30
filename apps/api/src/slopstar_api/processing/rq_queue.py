"""Deliver preparation jobs through RQ. SQLite remains the source of truth."""

import logging

from redis import Redis
from redis.exceptions import RedisError
from rq import Queue

from slopstar_api.library import PreparationJob
from slopstar_api.queue import QUEUE_NAME

logger = logging.getLogger(__name__)

# Named instead of imported, because the application does not depend on the worker.
JOB_FUNCTION = "slopstar_worker.jobs.prepare"
JOB_TIMEOUT = 60 * 60


def _rq_id(job: PreparationJob) -> str:
    return f"{job.video_id}_{job.job_id}_{job.retries}"


def _from_rq_id(value: str) -> PreparationJob:
    video_id, job_id, retries = value[:11], *value[12:].split("_")
    return PreparationJob(video_id, job_id, int(retries))


class RqPreparationQueue:
    def __init__(self, connection: Redis) -> None:
        self._queue = Queue(QUEUE_NAME, connection=connection)

    def request(self, job: PreparationJob) -> None:
        try:
            self._queue.enqueue_call(
                JOB_FUNCTION,
                args=(job.video_id, job.job_id, job.retries),
                job_id=_rq_id(job),
                timeout=JOB_TIMEOUT,
                result_ttl=0,
                failure_ttl=0,
            )
        except RedisError:
            logger.warning("Redis is unavailable. The worker picks up %s later.", job.video_id)

    def waiting(self) -> set[PreparationJob]:
        return {_from_rq_id(value) for value in self._queue.get_job_ids()}
