# ADR 0010 — Desktop compatibility and reproducible experiments

Accepted · 2026-12-30 · [Feasibility epic](https://github.com/nslks/slopstar/issues/1)

## Context

An early Chromium-only test could hide audio and device compatibility problems. Single-machine measurements also leave portability uncertain.

## Decision

Target desktop browsers across engines from the first release. Include Chrome, Edge, Firefox and Safari wherever available. Target local Docker operation on macOS, Windows and Linux. Start measurements on Apple Silicon macOS and track verification separately for each platform and browser. The [test plan](../testing.md#desktop-compatibility) defines the initial matrix.

Keep [experiments](../../experiments/README.md) inside this repository, isolated from production imports. Each executable experiment documents its Docker commands, test conditions and results. Require review before reusing experimental code.

## Alternatives and consequences

A single-engine launch would reduce test effort but defer compatibility risks. A separate prototype repository would make it harder to reproduce the experiment against an exact revision. Hardware checks require real hosts and remain distinct from containerized automation.

## Verification

Record engine and browser versions, device counts and observed limitations. Verify reproducibility on a clean checkout. Keep untested combinations visible. Phone input remains deferred under [ADR 0003](0003-local-prototype.md).
