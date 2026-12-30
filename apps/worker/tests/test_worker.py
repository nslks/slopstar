"""Integration tests against the Redis service from compose.test.yaml."""

from collections.abc import Iterator
from datetime import UTC, datetime
from pathlib import Path

import pytest
from redis import Redis

from slopstar_api.database import open_database, upgrade
from slopstar_api.library import EntryStatus, LibraryEntry, PreparationTracker, job_of
from slopstar_api.library.storage import SqlLibraryRepository
from slopstar_api.processing import FailureReason, PreparationError, StageContext
from slopstar_api.processing.rq_queue import RqPreparationQueue
from slopstar_api.queue import WORKER_PRESENCE_KEY, QueueProbe, connect, connect_for_requests
from slopstar_worker import jobs
from slopstar_worker.jobs import build_service
from slopstar_worker.main import PRESENCE_TTL, PreparationWorker, create_worker

ENTRY = LibraryEntry(
    video_id="_bcdefghi-_",
    title="Song",
    artist="Band",
    added_at=datetime(2026, 12, 30, tzinfo=UTC),
    job_id="a" * 32,
)


class NoVocalsStage:
    name = "separate"

    def run(self, context: StageContext) -> None:
        raise PreparationError(FailureReason.NO_VOCALS)


@pytest.fixture
def redis() -> Iterator[Redis]:
    connection = connect()
    connection.flushdb()
    yield connection
    connection.flushdb()
    connection.close()


@pytest.fixture
def library(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> SqlLibraryRepository:
    monkeypatch.setenv("SLOPSTAR_DATA_DIR", str(tmp_path))
    # The forked job inherits this, so it never tries to retrieve a video.
    monkeypatch.setattr(jobs, "build_stages", lambda songs: [NoVocalsStage()])
    engine = open_database(tmp_path)
    upgrade(engine)
    repository = SqlLibraryRepository(engine)
    repository.add(ENTRY)
    return repository


def worker_for(redis: Redis) -> PreparationWorker:
    return create_worker(redis, build_service())


def status(library: SqlLibraryRepository) -> tuple[EntryStatus, str | None]:
    entry = library.get(ENTRY.video_id)
    assert entry
    return entry.status, entry.error


@pytest.mark.parametrize("deliveries", [0, 1, 2])
def test_every_entry_reaches_a_result(
    redis: Redis, library: SqlLibraryRepository, deliveries: int
) -> None:
    # Without a delivery, the entry was added while Redis was unavailable.
    for _ in range(deliveries):
        RqPreparationQueue(redis).request(job_of(ENTRY))
    worker_for(redis).work(burst=True)
    assert status(library) == (EntryStatus.FAILED, "no_vocals")
    assert RqPreparationQueue(redis).waiting() == set()


def test_queue_lists_waiting_jobs(redis: Redis) -> None:
    queue = RqPreparationQueue(redis)
    queue.request(job_of(ENTRY))
    assert queue.waiting() == {job_of(ENTRY)}


def test_unavailable_redis_does_not_fail_the_request() -> None:
    RqPreparationQueue(connect_for_requests("redis://127.0.0.1:1/0")).request(job_of(ENTRY))


def test_interrupted_entry_is_queued_again(redis: Redis, library: SqlLibraryRepository) -> None:
    PreparationTracker(library).claim(job_of(ENTRY), "retrieve")
    worker_for(redis).work(burst=True)
    entry = library.get(ENTRY.video_id)
    assert entry
    assert (entry.status, entry.retries) == (EntryStatus.QUEUED, 1)


def test_probe_follows_the_presence_of_the_worker(
    redis: Redis, library: SqlLibraryRepository
) -> None:
    probe = QueueProbe(redis)
    assert probe.queue_available()
    assert not probe.worker_available()
    worker = worker_for(redis)
    worker.register_birth()
    worker.heartbeat()
    assert probe.worker_available()
    worker.register_death()
    assert not probe.worker_available()


def test_presence_expires_after_a_crash_and_returns_after_a_redis_restart(
    redis: Redis, library: SqlLibraryRepository
) -> None:
    worker = worker_for(redis)
    worker.heartbeat()
    assert 0 < redis.ttl(WORKER_PRESENCE_KEY) <= PRESENCE_TTL
    redis.flushdb()
    assert not QueueProbe(redis).worker_available()
    worker.heartbeat()
    assert QueueProbe(redis).worker_available()
