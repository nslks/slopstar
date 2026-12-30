# ADR 0009 — Use the same Docker checks locally and in CI

Accepted · 2026-12-30 · [Related issue #20](https://github.com/nslks/slopstar/issues/20)

## Context

Contributors and agents need a consistent definition of a finished issue.

## Decision

Use the Make interface, containerized tooling, architecture checks and a 90% minimum for domain logic. Run required checks on pull requests. See the [implementation guidance](../testing.md).

## Alternatives and consequences

Per-developer commands drift from CI. Shared checks require maintenance and physical audio tests still need hardware.

## Verification

Confirm a dependency violation, failing test and below-threshold coverage each fail the check.
