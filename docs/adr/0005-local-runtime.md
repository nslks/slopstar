# ADR 0005 — Separate interactive work from preparation

Accepted · 2026-12-30 · [Related issue #24](https://github.com/nslks/slopstar/issues/24)

## Context

A long processing job must leave the local game responsive and recover after interruption.

## Decision

Run three Compose services. FastAPI serves the Vite build and the API. Redis queues RQ jobs. A Python worker executes preparation. Use SQLAlchemy, Alembic and Pydantic with SQLite for durable state. Keep permitted assets in the local data directory. See the [implementation guidance](../architecture/data-flow.md).

## Alternatives and consequences

An SQLite-only queue needs custom execution and retry handling. RQ adds an internal service and a recovery obligation when queue and database disagree.

## Verification

Interrupt a job, restart without queue state and verify that the library recovers exactly once.
