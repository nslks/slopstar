"""Run queued preparation jobs."""

import logging

from redis import Redis
from redis.client import Pipeline
from rq import Queue, Worker

from slopstar_api.processing import PreparationService
from slopstar_api.processing.rq_queue import RqPreparationQueue
from slopstar_api.queue import QUEUE_NAME, WORKER_PRESENCE_KEY, connect
from slopstar_worker.jobs import build_service

logger = logging.getLogger(__name__)

# RQ waits for a job up to 15 seconds less than this before the next heartbeat.
WORKER_TTL = 30
# Must exceed both the idle interval and RQ's 30 second heartbeat during a job.
PRESENCE_TTL = 45
RECONCILE_INTERVAL = 10


class PreparationWorker(Worker):
    """The only worker of an installation. Announces its presence and recovers lost jobs."""

    preparation: PreparationService

    def heartbeat(self, timeout: int | None = None, pipeline: Pipeline | None = None) -> None:
        super().heartbeat(timeout, pipeline)
        connection = pipeline if pipeline is not None else self.connection
        connection.set(WORKER_PRESENCE_KEY, self.name, ex=PRESENCE_TTL)

    def register_death(self) -> None:
        super().register_death()
        self.connection.delete(WORKER_PRESENCE_KEY)

    def run_maintenance_tasks(self) -> None:
        # RQ calls this between jobs, so an entry still marked as processing was interrupted.
        super().run_maintenance_tasks()
        try:
            self.preparation.reconcile(RqPreparationQueue(self.connection))
        except Exception:
            logger.exception("Reconciliation failed and will be repeated")


def create_worker(connection: Redis, preparation: PreparationService) -> PreparationWorker:
    worker = PreparationWorker(
        [Queue(QUEUE_NAME, connection=connection)],
        connection=connection,
        worker_ttl=WORKER_TTL,
        maintenance_interval=RECONCILE_INTERVAL,
    )
    worker.preparation = preparation
    return worker


def main() -> None:
    create_worker(connect(), build_service()).work()


if __name__ == "__main__":
    main()
