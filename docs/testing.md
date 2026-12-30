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

PR checks cover formatting, lint, types, unit, component, integration and architecture tests, domain coverage, frontend build and Docker builds. Record reproducible E2E and hardware evidence for relevant changes. Required checks must pass before merge. The [Check workflow](../.github/workflows/check.yml) runs `make check` and starts the built application. Architecture tests, domain coverage and E2E tests join it with [#53](https://github.com/nslks/slopstar/issues/53), [#20](https://github.com/nslks/slopstar/issues/20) and [#58](https://github.com/nslks/slopstar/issues/58).

## Desktop compatibility

Target broad desktop support from day one. Use the following initial matrix to organize evidence. Extend it for additional browsers as needed. No combination has been verified yet.

| Host | Initial browser targets |
| --- | --- |
| macOS, Apple Silicon first | Safari, Firefox, Chrome, Edge |
| Windows | Firefox, Chrome, Edge |
| Linux | Firefox, Chrome, Edge |

Run automated scenarios across Chromium, Firefox and WebKit. Record the actual runtime used. Report Safari and individual browser results only after testing the corresponding browser. Test local Docker startup and persistence separately from host browser microphone access.

For each run, record the commit, OS, CPU architecture, browser version, permission outcome, playback and scoring behavior, USB device count and recovery after disconnect. Classify each case as passed, failed, blocked or untested. Link evidence in [#52](https://github.com/nslks/slopstar/issues/52) and [#47](https://github.com/nslks/slopstar/issues/47).
