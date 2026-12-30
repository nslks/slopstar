"""Run queued preparation jobs."""

from redis import Redis
from redis.client import Pipeline
from rq import Queue, Worker

from slopstar_api.queue import QUEUE_NAME, WORKER_PRESENCE_KEY, connect

# RQ waits for a job up to 15 seconds less than this before the next heartbeat.
WORKER_TTL = 30
# Must exceed both the idle interval and RQ's 30 second heartbeat during a job.
PRESENCE_TTL = 45


class PreparationWorker(Worker):
    """Worker that announces its presence with every heartbeat."""

    def heartbeat(self, timeout: int | None = None, pipeline: Pipeline | None = None) -> None:
        super().heartbeat(timeout, pipeline)
        connection = pipeline if pipeline is not None else self.connection
        connection.set(WORKER_PRESENCE_KEY, self.name, ex=PRESENCE_TTL)

    def register_death(self) -> None:
        super().register_death()
        self.connection.delete(WORKER_PRESENCE_KEY)


def create_worker(connection: Redis) -> PreparationWorker:
    return PreparationWorker(
        [Queue(QUEUE_NAME, connection=connection)], connection=connection, worker_ttl=WORKER_TTL
    )


def main() -> None:
    create_worker(connect()).work()


if __name__ == "__main__":
    main()
