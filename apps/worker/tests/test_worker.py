"""Integration tests against the Redis service from compose.test.yaml."""

from collections.abc import Iterator

import pytest
from redis import Redis
from rq import Queue

from slopstar_api.queue import QUEUE_NAME, WORKER_PRESENCE_KEY, QueueProbe, connect
from slopstar_worker.main import PRESENCE_TTL, create_worker


@pytest.fixture
def redis() -> Iterator[Redis]:
    connection = connect()
    connection.flushdb()
    yield connection
    connection.flushdb()
    connection.close()


def test_executes_a_job_from_the_shared_queue(redis: Redis) -> None:
    job = Queue(QUEUE_NAME, connection=redis).enqueue(abs, -4)
    create_worker(redis).work(burst=True)
    assert job.return_value(refresh=True) == 4


def test_probe_follows_the_presence_of_the_worker(redis: Redis) -> None:
    probe = QueueProbe(redis)
    assert probe.queue_available()
    assert not probe.worker_available()
    worker = create_worker(redis)
    worker.register_birth()
    worker.heartbeat()
    assert probe.worker_available()
    worker.register_death()
    assert not probe.worker_available()


def test_presence_expires_after_a_crash_and_returns_after_a_redis_restart(redis: Redis) -> None:
    worker = create_worker(redis)
    worker.heartbeat()
    assert 0 < redis.ttl(WORKER_PRESENCE_KEY) <= PRESENCE_TTL
    redis.flushdb()
    assert not QueueProbe(redis).worker_available()
    worker.heartbeat()
    assert QueueProbe(redis).worker_available()
