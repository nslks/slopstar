# Verification strategy

| Scope | Tool | Evidence |
| --- | --- | --- |
| Domain units | Vitest and pytest | Deterministic scoring, transitions and library invariants |
| Component behavior | Testing Library | Mouse and keyboard flows, error and empty states |
| Integration | pytest | API, SQLite migration, Redis, worker restart and idempotence |
| End-to-end | Playwright | Selection through results, interruption and recovery |
| Architecture | dependency-cruiser and Import Linter | Allowed edges, forbidden imports and cycle checks |

Require at least 90% coverage of domain logic. Report TypeScript and Python domain results without diluting them with generated clients or UI coverage. No blanket threshold applies elsewhere. Agree the precise metric before configuring CI.

Generate synthetic test tones with known pitch, level and duration. Include silence, pitch changes, octave shifts, deliberate gaps and independent concurrent channels. Keep these tests separate from physical USB validation. Retain no player audio.

For the [hardware investigation](https://github.com/nslks/slopstar/issues/52), record computer, browser, interface, sample rate, device count, actual latency, drift, frame times and dropouts. Repeat idle and during processing. Mark untested cases explicitly. Track 60 FPS at 1080p as a target until a reference setup is measured.

PR checks cover formatting, lint, types, unit, component, integration and architecture tests, domain coverage, frontend build and Docker builds. Record reproducible E2E and hardware evidence for relevant changes. Required checks must pass before merge. No CI implementation exists in the documentation baseline.
