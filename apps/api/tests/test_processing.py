from collections.abc import Callable, Iterator, Sequence
from datetime import UTC, datetime, timedelta
from pathlib import Path

import pytest

from slopstar_api.database import open_database, upgrade
from slopstar_api.library import (
    EntryStatus,
    LibraryEntry,
    PreparationJob,
    PreparationTracker,
    job_of,
)
from slopstar_api.library.storage import SqlLibraryRepository
from slopstar_api.processing import (
    FailureReason,
    PreparationError,
    PreparationService,
    ReportProgress,
    Stage,
    StageContext,
    TransientPreparationError,
)
from slopstar_api.processing.song_files import SongFiles
from slopstar_api.processing.workspaces import DirectoryWorkspaces

VIDEO = "abcdefghi-_"
START = datetime(2026, 12, 30, tzinfo=UTC)


class Clock:
    def __init__(self) -> None:
        self.time = START

    def __call__(self) -> datetime:
        return self.time


class FakeQueue:
    def __init__(self) -> None:
        self.jobs: list[PreparationJob] = []

    def request(self, job: PreparationJob) -> None:
        self.jobs.append(job)

    def waiting(self) -> set[PreparationJob]:
        return set(self.jobs)


class FakeStage:
    def __init__(self, name: str, action: Callable[[ReportProgress], None]) -> None:
        self.name = name
        self.action = action
        self.runs = 0

    def run(self, context: StageContext) -> None:
        assert context.video_id == VIDEO
        (context.workspace / self.name).touch()
        self.runs += 1
        self.action(context.report)


def succeed(_: ReportProgress) -> None:
    pass


def fail_with(error: Exception) -> Callable[[ReportProgress], None]:
    def action(_: ReportProgress) -> None:
        raise error

    return action


@pytest.fixture(autouse=True)
def data_dir(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> Path:
    monkeypatch.chdir(tmp_path)
    return tmp_path


def service_for(
    library: SqlLibraryRepository, stages: Sequence[Stage], clock: Clock | None = None
) -> PreparationService:
    workspaces = DirectoryWorkspaces(Path())
    songs = SongFiles(Path())
    tracker = PreparationTracker(library)
    return PreparationService(tracker, stages, workspaces, songs, clock or Clock())


def leftovers() -> list[str]:
    return sorted(path.name for path in Path("temporary").glob("*/*"))


@pytest.fixture
def library(tmp_path: Path) -> Iterator[SqlLibraryRepository]:
    engine = open_database(tmp_path)
    upgrade(engine)
    repository = SqlLibraryRepository(engine)
    add(repository, "first")
    yield repository
    engine.dispose()


def add(library: SqlLibraryRepository, job_id: str) -> None:
    library.add(
        LibraryEntry(video_id=VIDEO, title="Song", artist="Band", added_at=START, job_id=job_id)
    )


def current(library: SqlLibraryRepository) -> LibraryEntry:
    entry = library.get(VIDEO)
    assert entry
    return entry


def test_runs_stages_in_order_and_exposes_progress(library: SqlLibraryRepository) -> None:
    seen: list[tuple[EntryStatus, str | None, float | None]] = []

    def observe(report: ReportProgress) -> None:
        for progress in (None, 0.5):
            if progress:
                report(progress)
            entry = current(library)
            seen.append((entry.status, entry.stage, entry.progress))

    stages = [FakeStage("one", observe), FakeStage("two", observe)]
    service_for(library, stages).prepare(job_of(current(library)))
    running = EntryStatus.PROCESSING
    assert seen == [
        (running, "one", None),
        (running, "one", 0.5),
        (running, "two", None),
        (running, "two", 0.5),
    ]
    assert current(library).status is EntryStatus.READY


def test_duplicate_delivery_runs_once(library: SqlLibraryRepository) -> None:
    stage = FakeStage("one", succeed)
    service = service_for(library, [stage])
    job = job_of(current(library))
    service.prepare(job)
    service.prepare(job)
    assert stage.runs == 1


@pytest.mark.parametrize(
    ("error", "code"),
    [
        (PreparationError(FailureReason.NO_VOCALS), "no_vocals"),
        (RuntimeError("secret detail"), "internal_error"),
    ],
)
def test_permanent_failures_surface_at_once(
    library: SqlLibraryRepository, error: Exception, code: str
) -> None:
    later = FakeStage("two", succeed)
    stages = [FakeStage("one", fail_with(error)), later]
    service_for(library, stages).prepare(job_of(current(library)))
    entry = current(library)
    assert (entry.status, entry.error, later.runs) == (EntryStatus.FAILED, code, 0)


def test_transient_failures_retry_three_times_when_due(library: SqlLibraryRepository) -> None:
    clock = Clock()
    error = TransientPreparationError(FailureReason.INTERRUPTED)
    stage = FakeStage("one", fail_with(error))
    service = service_for(library, [stage], clock)
    for delay in (timedelta(seconds=15), timedelta(minutes=1), timedelta(minutes=5)):
        service.prepare(job_of(current(library)))
        assert current(library).status is EntryStatus.QUEUED
        queue = FakeQueue()
        clock.time += delay - timedelta(seconds=1)
        service.reconcile(queue)
        assert queue.jobs == []
        clock.time += timedelta(seconds=1)
        service.reconcile(queue)
        service.reconcile(queue)
        assert queue.jobs == [job_of(current(library))]
    service.prepare(job_of(current(library)))
    assert (current(library).error, stage.runs) == ("interrupted", 4)


def test_interrupted_jobs_recover_without_a_new_budget(library: SqlLibraryRepository) -> None:
    clock = Clock()
    tracker = PreparationTracker(library)
    service = service_for(library, [FakeStage("one", succeed)], clock)
    for retries in range(4):
        job = job_of(current(library))
        assert job.retries == retries
        assert tracker.claim(job, "one")
        service.reconcile(FakeQueue())
        clock.time += timedelta(hours=1)
    assert (current(library).status, current(library).error) == (EntryStatus.FAILED, "interrupted")


def test_lost_requests_are_repeated(library: SqlLibraryRepository) -> None:
    queue = FakeQueue()
    service = service_for(library, [FakeStage("one", succeed)])
    service.reconcile(queue)
    assert queue.jobs == [job_of(current(library))]


@pytest.mark.parametrize("added_again", [False, True])
def test_removal_stops_the_running_job(library: SqlLibraryRepository, added_again: bool) -> None:
    def remove(_: ReportProgress) -> None:
        library.remove(VIDEO)
        if added_again:
            add(library, "second")

    later = FakeStage("two", succeed)
    stages = [FakeStage("one", remove), later]
    service_for(library, stages).prepare(job_of(current(library)))
    assert later.runs == 0
    if added_again:
        entry = current(library)
        assert (entry.status, entry.job_id) == (EntryStatus.QUEUED, "second")
    else:
        assert library.get(VIDEO) is None


def test_files_survive_retries_but_not_the_job(library: SqlLibraryRepository) -> None:
    clock = Clock()
    error = TransientPreparationError(FailureReason.NETWORK)
    service = service_for(library, [FakeStage("one", fail_with(error))], clock)
    for _ in range(3):
        service.prepare(job_of(current(library)))
        service.reconcile(FakeQueue())
        assert leftovers() == ["one"]
    service.prepare(job_of(current(library)))
    assert current(library).error == "network_error"
    assert leftovers() == []


def test_reconciliation_removes_files_of_deleted_entries(library: SqlLibraryRepository) -> None:
    workspace = DirectoryWorkspaces(Path()).open(job_of(current(library)))
    (workspace / "file").touch()
    service = service_for(library, [FakeStage("one", succeed)])
    service.reconcile(FakeQueue())
    assert leftovers() == ["file"]
    library.remove(VIDEO)
    service.reconcile(FakeQueue())
    assert leftovers() == []


def test_reconciliation_removes_songs_of_deleted_entries(library: SqlLibraryRepository) -> None:
    song = Path("songs") / VIDEO
    song.mkdir(parents=True)
    service = service_for(library, [FakeStage("one", succeed)])
    service.reconcile(FakeQueue())
    assert song.exists()
    library.remove(VIDEO)
    service.reconcile(FakeQueue())
    assert not song.exists()
