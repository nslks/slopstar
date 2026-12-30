"""Stream the library to the browser as Server-Sent Events."""

import asyncio
from collections.abc import AsyncIterator, Callable

from starlette.concurrency import run_in_threadpool

POLL_INTERVAL = 0.5
# A comment keeps the connection alive and reveals closed ones.
KEEP_ALIVE_POLLS = 30


async def snapshots(render: Callable[[], str]) -> AsyncIterator[str]:
    """Send the current state first and again after each change.

    The worker changes SQLite from another process, so the state is polled. Every event is
    complete. Lost, repeated or merged events therefore cannot leave the browser inconsistent.
    """
    sent: str | None = None
    quiet = 0
    while True:
        current = await run_in_threadpool(render)
        if current != sent:
            sent, quiet = current, 0
            yield f"event: entries\ndata: {current}\n\n"
        elif quiet >= KEEP_ALIVE_POLLS:
            quiet = 0
            yield ": keep-alive\n\n"
        quiet += 1
        await asyncio.sleep(POLL_INTERVAL)
