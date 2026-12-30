# ADR 0008 — Version prepared data independently from the worker

Accepted · 2026-12-30 · [Related issue #18](https://github.com/nslks/slopstar/issues/18)

## Context

Model replacements should preserve compatible games and avoid unnecessary computation.

## Decision

Compose interchangeable stages, validate checkpoints and publish versioned JSON with model and pipeline provenance. Reprocess completed songs only on explicit request. See the [implementation guidance](../architecture/processing-pipeline.md).

## Alternatives and consequences

A single opaque conversion cannot resume cheaply. Checkpoints require permissions, invalidation and cleanup. YouTube feasibility remains unresolved.

## Verification

Change one stage, interrupt a retry and confirm only valid permitted artifacts are reused.
