"""Run queued preparation jobs."""

from redis import Redis
from rq import Queue, Worker

from slopstar_api.queue import QUEUE_NAME, connect

# A killed worker disappears from the health report after this many seconds.
WORKER_TTL = 60


def create_worker(connection: Redis) -> Worker:
    return Worker(
        [Queue(QUEUE_NAME, connection=connection)], connection=connection, worker_ttl=WORKER_TTL
    )


def main() -> None:
    create_worker(connect()).work()


if __name__ == "__main__":
    main()
