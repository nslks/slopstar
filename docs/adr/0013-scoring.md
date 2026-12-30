# ADR 0013 — Score hit time per note

Accepted · 2026-12-31 · Related issue [#32](https://github.com/nslks/slopstar/issues/32)

## Context

[The specification](../product-spec.md#4-scoring-and-presentation) asks for scoring by pitch, timing and duration, three difficulties, golden notes and a separate hit rate, without fixing numbers.

## Decision

- **Tolerance:** Easy accepts 2 semitones from the target, Normal 1 and Hard 0.5, limits included. Octaves are ignored.
- **Points:** 10 per second of hit note time. A partly hit note counts for the part that was hit. The total is rounded once at the end. There is no maximum.
- **Golden notes:** Hit time counts double. A golden note counts as caught from half of its length. The longest note of each 30 seconds is golden if it lasts at least 400 ms.
- **Hit rate:** Hit note time divided by all note time of the song. A song without note time has a hit rate of 0.
- **Winner:** Most points, without compensation between difficulties. Equal points share the rank.
- Time that was already scored never counts again.

## Alternatives and consequences

A normalized maximum such as 10,000 points would make songs comparable but contradicts the varying maximum in the specification. A handicap between difficulties would be fairer in mixed rounds but harder to explain. Singers on Easy therefore have an advantage, and the results show the difficulty.

## Verification

Test the limits of every tolerance, octaves, early, late, long, missed and golden notes, silence, repeated time and a song without notes in `packages/game-engine`.
