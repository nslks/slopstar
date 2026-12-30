"""SQLite connection and schema upgrades in the local data root."""

from datetime import UTC, datetime
from pathlib import Path
from typing import Any

from alembic import command
from alembic.config import Config
from sqlalchemy import DateTime, Dialect, Engine, create_engine, event
from sqlalchemy.orm import DeclarativeBase
from sqlalchemy.pool import NullPool
from sqlalchemy.types import TypeDecorator

DATABASE_NAME = "slopstar.db"


class Base(DeclarativeBase):
    pass


class UtcDateTime(TypeDecorator[datetime]):
    """Stores UTC because SQLite drops time zones."""

    impl = DateTime
    cache_ok = True

    def process_bind_param(self, value: datetime | None, dialect: Dialect) -> datetime | None:
        return value.astimezone(UTC).replace(tzinfo=None) if value else None

    def process_result_value(self, value: datetime | None, dialect: Dialect) -> datetime | None:
        return value.replace(tzinfo=UTC) if value else None


def _configure(connection: Any, _record: object) -> None:
    # WAL keeps reads possible while the worker writes. Waiting covers short write overlaps.
    connection.execute("PRAGMA busy_timeout = 5000")
    connection.execute("PRAGMA journal_mode = WAL")
    connection.execute("PRAGMA foreign_keys = ON")


def open_database(data_dir: Path) -> Engine:
    data_dir.mkdir(parents=True, exist_ok=True)
    # The worker forks for each job. SQLite connections must not cross a fork, so keep none open.
    engine = create_engine(f"sqlite:///{data_dir / DATABASE_NAME}", poolclass=NullPool)
    event.listen(engine, "connect", _configure)
    return engine


def upgrade(engine: Engine, revision: str = "head") -> None:
    """Apply missing migrations. Fails if the database is newer than this version."""
    config = Config()
    config.set_main_option("script_location", "slopstar_api:migrations")
    with engine.begin() as connection:
        config.attributes["connection"] = connection
        command.upgrade(config, revision)
