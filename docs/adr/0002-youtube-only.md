# ADR 0002 — YouTube as the only song input

Accepted · 2026-12-30

## Context

The owner wants guests to add a song from one familiar link without manual preparation. Local uploads were considered and declined. See [the feasibility gate](../product-spec.md#7-first-epic-and-feasibility-gate).

## Decision

Accept only YouTube video URLs. Use the video ID for deduplication. Keep the library entry distinct from the ability to play the video. This decision covers input and identity only.

## Consequences

The application cannot assume access to a permanent copy, separated audio or timed lyrics. If no approved path meets the goals, document the gap and return the scope decision to the owner. Do not silently introduce a file import fallback.

[ADR 0011](0011-local-media-retrieval.md) proposes the media path.

## Verification

[Review permissions](https://github.com/nslks/slopstar/issues/17) and [test duplicate handling](https://github.com/nslks/slopstar/issues/23). Check source removal before promising persistent playback.
