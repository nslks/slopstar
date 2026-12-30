# Data flow and recovery

1. FastAPI validates the URL and checks the normalized video ID. Persist the entry and queued state in SQLite before submitting its job to RQ. Return the library entry promptly.
2. Redis carries task references. SQLite holds the durable job status. Reconcile unscheduled work after interruption. While idle, the worker checks SQLite at most every 25 seconds, requeues due entries that Redis lost and treats entries still marked as processing as interrupted. Exactly one worker may run per installation. Guard retries against duplicate execution with a stable task identity and check the current attempt before publishing.
3. The worker performs the [pipeline](processing-pipeline.md) outside database transactions. Keep writes short. Expose status changes through the API. On reconnect the browser reads the current snapshot.
4. Only publish validated artifacts. A deletion or superseded attempt must prevent late completion from restoring an entry. Preserve the previous working version until replacement succeeds.
5. The main browser loads a ready reference. It runs each round locally and discards results on exit. Never send live voice samples through Redis.

## Persistent layout

Use a single local data root. Compose keeps it in the named volume `slopstar_data`, mounted at `/data`. A volume avoids host permission differences and lets SQLite use write-ahead logging. The application applies missing migrations before it accepts requests and refuses to start on a database from a newer version. SQLite holds metadata, preferences, status and provenance in slopstar.db. Place permitted durable artifacts in songs/, disposable data in cache/ and incomplete work in temporary/. A cache loss must not silently erase the catalog. Keep the data root outside version control. Test Alembic migrations against a copy of the previous schema before upgrades.
