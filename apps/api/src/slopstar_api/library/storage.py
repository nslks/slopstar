"""SQLite storage for library entries."""

import builtins
from datetime import datetime

from sqlalchemy import Engine, delete, select, update
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Mapped, Session, mapped_column

from slopstar_api.database import Base, UtcDateTime
from slopstar_api.library._domain import (
    DuplicateEntryError,
    EntryStatus,
    LibraryEntry,
    UnknownEntryError,
)


class LibraryEntryRow(Base):
    __tablename__ = "library_entry"

    video_id: Mapped[str] = mapped_column(primary_key=True)
    title: Mapped[str]
    artist: Mapped[str]
    added_at: Mapped[datetime] = mapped_column(UtcDateTime)
    job_id: Mapped[str]
    retries: Mapped[int]
    not_before: Mapped[datetime | None] = mapped_column(UtcDateTime)
    status: Mapped[str]
    stage: Mapped[str | None]
    progress: Mapped[float | None]
    error: Mapped[str | None]
    duration_ms: Mapped[int | None]


def _to_row(entry: LibraryEntry) -> LibraryEntryRow:
    return LibraryEntryRow(
        video_id=entry.video_id,
        title=entry.title,
        artist=entry.artist,
        added_at=entry.added_at,
        job_id=entry.job_id,
        retries=entry.retries,
        not_before=entry.not_before,
        status=entry.status.value,
        stage=entry.stage,
        progress=entry.progress,
        error=entry.error,
        duration_ms=entry.duration_ms,
    )


def _to_entry(row: LibraryEntryRow) -> LibraryEntry:
    return LibraryEntry(
        video_id=row.video_id,
        title=row.title,
        artist=row.artist,
        added_at=row.added_at,
        job_id=row.job_id,
        retries=row.retries,
        not_before=row.not_before,
        status=EntryStatus(row.status),
        stage=row.stage,
        progress=row.progress,
        error=row.error,
        duration_ms=row.duration_ms,
    )


class SqlLibraryRepository:
    def __init__(self, engine: Engine) -> None:
        self._engine = engine

    def add(self, entry: LibraryEntry) -> None:
        try:
            with Session(self._engine) as session, session.begin():
                session.add(_to_row(entry))
        except IntegrityError as error:
            raise DuplicateEntryError(entry.video_id) from error

    def get(self, video_id: str) -> LibraryEntry | None:
        with Session(self._engine) as session:
            row = session.get(LibraryEntryRow, video_id)
            return _to_entry(row) if row else None

    def list(self) -> builtins.list[LibraryEntry]:
        order = (LibraryEntryRow.added_at.desc(), LibraryEntryRow.video_id)
        with Session(self._engine) as session:
            return [
                _to_entry(row) for row in session.scalars(select(LibraryEntryRow).order_by(*order))
            ]

    def advance(self, current: LibraryEntry, changed: LibraryEntry) -> bool:
        statement = (
            update(LibraryEntryRow)
            .where(
                LibraryEntryRow.video_id == current.video_id,
                LibraryEntryRow.job_id == current.job_id,
                LibraryEntryRow.retries == current.retries,
                LibraryEntryRow.status == current.status.value,
            )
            .values(
                job_id=changed.job_id,
                retries=changed.retries,
                not_before=changed.not_before,
                status=changed.status.value,
                stage=changed.stage,
                progress=changed.progress,
                error=changed.error,
                duration_ms=changed.duration_ms,
            )
            .returning(LibraryEntryRow.video_id)
        )
        with Session(self._engine) as session, session.begin():
            return session.scalar(statement) is not None

    def rename(self, video_id: str, title: str, artist: str) -> LibraryEntry:
        with Session(self._engine) as session, session.begin():
            row = session.get(LibraryEntryRow, video_id)
            if row is None:
                raise UnknownEntryError(video_id)
            row.title, row.artist = title, artist
            return _to_entry(row)

    def remove(self, video_id: str) -> None:
        statement = (
            delete(LibraryEntryRow)
            .where(LibraryEntryRow.video_id == video_id)
            .returning(LibraryEntryRow.video_id)
        )
        with Session(self._engine) as session, session.begin():
            if session.scalar(statement) is None:
                raise UnknownEntryError(video_id)
