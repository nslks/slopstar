from collections.abc import Iterator
from concurrent.futures import ThreadPoolExecutor
from dataclasses import replace
from datetime import UTC, datetime, timedelta, timezone
from pathlib import Path

import pytest
from alembic.autogenerate import compare_metadata
from alembic.migration import MigrationContext
from alembic.util import CommandError
from sqlalchemy import Engine, text
from sqlalchemy.exc import IntegrityError

from slopstar_api.database import Base, open_database, upgrade
from slopstar_api.library import (
    DuplicateEntryError,
    EntryStatus,
    LibraryEntry,
    LibraryRepository,
    UnknownEntryError,
)
from slopstar_api.library.storage import SqlLibraryRepository
from slopstar_api.settings import SettingsRepository, SoundSettings
from slopstar_api.settings.storage import SqlSettingsRepository

ENTRY = LibraryEntry(
    video_id="abcdefghi-_",
    title="Título",
    artist="Künstler",
    added_at=datetime(2026, 12, 30, 20, 0, 0, 123456, tzinfo=UTC),
    job_id="job",
    status=EntryStatus.PROCESSING,
    stage="separate",
    progress=0.4,
)


@pytest.fixture
def engine(tmp_path: Path) -> Iterator[Engine]:
    engine = open_database(tmp_path)
    upgrade(engine)
    yield engine
    engine.dispose()


def test_state_survives_a_restart(tmp_path: Path) -> None:
    settings = SoundSettings(master=0, vocals=100, microphone_3=1, effects_enabled=False)
    first = open_database(tmp_path / "data")
    upgrade(first)
    SqlLibraryRepository(first).add(ENTRY)
    SqlSettingsRepository(first).save(settings)
    first.dispose()

    second = open_database(tmp_path / "data")
    upgrade(second)
    library: LibraryRepository = SqlLibraryRepository(second)
    preferences: SettingsRepository = SqlSettingsRepository(second)
    assert library.get(ENTRY.video_id) == ENTRY
    assert preferences.load() == settings
    second.dispose()


def test_upgrade_preserves_a_library_from_the_first_schema(tmp_path: Path) -> None:
    engine = open_database(tmp_path)
    upgrade(engine, "0001")
    with engine.begin() as connection:
        connection.execute(
            text(
                "INSERT INTO library_entry VALUES ('abcdefghi-_', 'Título', 'Künstler',"
                " '2026-12-30 20:00:00.123456', 'processing', 'separate', 0.4, NULL)"
            )
        )
    upgrade(engine)
    [entry] = SqlLibraryRepository(engine).list()
    assert len(entry.job_id) == 32
    assert replace(entry, job_id="job") == ENTRY
    assert SqlSettingsRepository(engine).load() == SoundSettings()
    engine.dispose()


def test_migrations_match_the_models(engine: Engine) -> None:
    with engine.connect() as connection:
        assert compare_metadata(MigrationContext.configure(connection), Base.metadata) == []


def test_refuses_a_database_from_a_newer_version(engine: Engine) -> None:
    with engine.begin() as connection:
        connection.execute(text("UPDATE alembic_version SET version_num = '9999'"))
    with pytest.raises(CommandError):
        upgrade(engine)


def test_library_lists_newest_first_across_time_zones(engine: Engine) -> None:
    library = SqlLibraryRepository(engine)
    later = replace(
        ENTRY,
        video_id="bbbbbbbbbbb",
        added_at=datetime(2026, 12, 30, 20, 0, tzinfo=timezone(timedelta(hours=-1))),
    )
    library.add(later)
    library.add(ENTRY)
    assert library.list() == [later, ENTRY]


def test_library_advances_and_removes_entries(engine: Engine) -> None:
    library = SqlLibraryRepository(engine)
    library.add(ENTRY)
    failed = replace(ENTRY, status=EntryStatus.FAILED, stage=None, progress=None, error="No signal")
    assert library.advance(ENTRY, failed)
    assert not library.advance(ENTRY, failed)
    assert library.get(ENTRY.video_id) == failed
    library.remove(ENTRY.video_id)
    assert library.get(ENTRY.video_id) is None


def test_late_changes_do_not_restore_a_removed_entry(engine: Engine) -> None:
    library = SqlLibraryRepository(engine)
    assert not library.advance(ENTRY, ENTRY)
    with pytest.raises(UnknownEntryError):
        library.remove(ENTRY.video_id)
    assert library.list() == []


def test_concurrent_additions_keep_one_entry(engine: Engine) -> None:
    library = SqlLibraryRepository(engine)

    def add(_: int) -> bool:
        try:
            library.add(ENTRY)
        except DuplicateEntryError:
            return False
        return True

    with ThreadPoolExecutor(8) as pool:
        assert sum(pool.map(add, range(16))) == 1


def test_database_rejects_volumes_out_of_range(engine: Engine) -> None:
    SqlSettingsRepository(engine).save(SoundSettings())
    with pytest.raises(IntegrityError), engine.begin() as connection:
        connection.execute(text("UPDATE sound_settings SET master = 101"))


@pytest.mark.parametrize("damage", ["master = 500", "vocals = 'loud'"])
def test_damaged_settings_fall_back_to_the_defaults(engine: Engine, damage: str) -> None:
    settings = SqlSettingsRepository(engine)
    settings.save(SoundSettings(master=10))
    with engine.connect() as connection:
        connection.execute(text("PRAGMA ignore_check_constraints = ON"))
        connection.execute(text(f"UPDATE sound_settings SET {damage}"))
        connection.commit()
    assert settings.load() == SoundSettings()
    settings.save(SoundSettings(master=20))
    assert settings.load() == SoundSettings(master=20)
