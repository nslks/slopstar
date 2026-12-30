# ADR 0004 — Use a modular monolith in one repository

Accepted · 2026-12-30 · [Related issue #19](https://github.com/nslks/slopstar/issues/19)

## Context

One computer runs a game with several distinct business rules. Independent service deployments would complicate local setup.

## Decision

Use pragmatic domain-driven design across React, FastAPI and the Python worker. Group code by capability, expose explicit boundaries and enforce inward dependencies with tests. Keep web, API and worker in one repository. See the [implementation guidance](../architecture/dependency-rules.md).

## Alternatives and consequences

Microservices would add network contracts and deployment overhead. Modules still need explicit ownership and enforcement.

## Verification

Deliberately import a foreign private module and confirm CI rejects the edge.
