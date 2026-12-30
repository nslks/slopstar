# ADR 0007 — Drive a browser engine from playback time

Accepted · 2026-12-30 · [Related issue #52](https://github.com/nslks/slopstar/issues/52)

## Context

Per-frame React updates and independent clocks can interfere with timing and resource use.

## Decision

Use a pure TypeScript state machine, Canvas 2D and a playback-based clock. Capture with Web Audio and AudioWorklets. Evaluate existing open-source pitch detectors. See the [implementation guidance](../architecture/audio-engine.md).

## Alternatives and consequences

A general game engine adds unused features. We own timing, gap handling and synchronization. CSS and optional decorative 3D stay outside scoring.

## Verification

Measure frame pacing, drift and independent USB input timing during concurrent preparation.
