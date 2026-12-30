# ADR 0006 — Use REST, SSE and generated types

Accepted · 2026-12-30 · [Related issue #20](https://github.com/nslks/slopstar/issues/20)

## Context

The browser initiates changes and needs background progress while playing.

## Decision

Use REST for reads and commands, Server-Sent Events for updates and generated strict TypeScript types from the FastAPI OpenAPI document. See the [implementation guidance](../contracts/api.md).

## Alternatives and consequences

Polling produces redundant requests. Bidirectional sockets add unnecessary coordination. Reconnection still needs a snapshot.

## Verification

Change a response schema and test client type checking. Disconnect during an update and confirm convergence.
