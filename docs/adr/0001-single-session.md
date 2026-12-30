# ADR 0001 — One active session per instance

Partially superseded by [ADR 0003](0003-local-prototype.md) for access and phone scope. The one-session rule stands. Originally accepted · 2026-12-30

## Context

A private gathering uses one shared screen and up to four singers. The owner wants simple access without accounts, parallel rooms or remote spectators. See [product specification, section 1](../product-spec.md#1-access-and-sessions).

## Decision

Allow one active game session per installation. A second authorized game client sees an in-use notice. A temporary microphone link can join the active session without obtaining full access. All authorized browsers share the same persistent song library.

## Alternatives and consequences

Parallel rooms would allow independent gatherings but require separate room membership, control and recovery rules. Separate installations give independent groups their own libraries and settings. The single-session design still requires recovery when the controlling browser disappears. The mechanism remains open for architecture review.

## Verification

Start a session, try to start another from a second browser and join the first with a phone. Confirm that only the second game is blocked and the phone cannot manage the library. End the session and verify that the second browser can start a new one and the old phone link no longer works.
