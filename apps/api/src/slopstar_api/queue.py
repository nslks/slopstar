"""Connection to the job queue shared by the application and the worker."""

import os

from redis import Redis
from redis.backoff import NoBackoff
from redis.exceptions import RedisError
from redis.retry import Retry
from rq import Worker

QUEUE_NAME = "preparation"


def queue_url() -> str:
    return os.environ.get("SLOPSTAR_REDIS_URL", "redis://localhost:6379/0")


def connect() -> Redis:
    """Connect for background work, which may wait for Redis to return."""
    return Redis.from_url(queue_url())


def connect_for_requests(url: str | None = None) -> Redis:
    """Connect for HTTP requests, which must fail quickly instead of retrying."""
    return Redis.from_url(
        url or queue_url(),
        socket_connect_timeout=1,
        socket_timeout=1,
        retry=Retry(NoBackoff(), 0),
    )


class QueueProbe:
    """Reports whether the queue answers and a worker is registered."""

    def __init__(self, connection: Redis) -> None:
        self._connection = connection

    def queue_available(self) -> bool:
        try:
            return bool(self._connection.ping())
        except RedisError:
            return False

    def worker_available(self) -> bool:
        try:
            return Worker.count(connection=self._connection) > 0
        except RedisError:
            return False
