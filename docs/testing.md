# Verification strategy

| Scope | Tool | Evidence |
| --- | --- | --- |
| Domain units | Vitest and pytest | Deterministic scoring, transitions and library invariants |
| Component behavior | Testing Library | Mouse and keyboard flows, error and empty states |
| Integration | pytest | API, SQLite migration, Redis, worker restart and idempotence |
| End-to-end | Playwright | Selection through results, interruption and recovery |
| Architecture | dependency-cruiser and Import Linter | Allowed edges, forbidden imports and cycle checks |

`make test` requires at least 90% coverage of the domain logic, separately for the game engine, the rules of the web contexts and the Python rules and use cases. The TypeScript thresholds count statements, branches, functions and lines. The Python threshold combines lines and branches. Generated clients, components and adapters are left out and have no threshold.

Generate synthetic test tones with known pitch, level and duration. Include silence, pitch changes, octave shifts, deliberate gaps and independent concurrent channels. Keep these tests separate from physical USB validation. Retain no player audio.

For the [hardware investigation](https://github.com/nslks/slopstar/issues/52), record computer, browser, interface, sample rate, device count, actual latency, drift, frame times and dropouts. Repeat idle and during processing. Mark untested cases explicitly. Track 60 FPS at 1080p as a target until a reference setup is measured.

PR checks cover formatting, lint, types, unit, component, integration and architecture tests, domain coverage, frontend build and Docker builds. Record reproducible E2E and hardware evidence for relevant changes. Required checks must pass before merge. The [Check workflow](../.github/workflows/check.yml) runs `make check` and starts the built application. That includes the architecture checks and the domain coverage. The browser tests run next to it, one job per browser.

## Browser tests

`make -j3 e2e` runs `apps/e2e` in Chromium, Firefox and WebKit side by side, `make e2e-firefox` in one of them. Each browser gets its own application with generated songs and no internet access. Screenshots, and traces of failures, land in `test-results`.

Oscillators replace the microphones. They follow the melody of the playing song in tune, an octave lower, three semitones off, with a second quieter voice, or not at all. The signal passes through the same analysis and scoring as a real microphone. This shows that independent voices, gaps, octaves and interruptions are scored correctly. It says nothing about USB hardware, rooms or loudspeakers.

The songs use VP9 and Opus, because the test browsers lack H.264 and AAC. Firefox needs a sound output to run any audio graph, so the test image offers a silent one.

## Desktop compatibility

Target broad desktop support from day one. Use the following initial matrix to organize evidence. Extend it for additional browsers as needed. No combination has been verified yet.

| Host | Initial browser targets |
| --- | --- |
| macOS, Apple Silicon first | Safari, Firefox, Chrome, Edge |
| Windows | Firefox, Chrome, Edge |
| Linux | Firefox, Chrome, Edge |

Run automated scenarios across Chromium, Firefox and WebKit. Record the actual runtime used. Report Safari and individual browser results only after testing the corresponding browser. Test local Docker startup and persistence separately from host browser microphone access.

For each run, record the commit, OS, CPU architecture, browser version, permission outcome, playback and scoring behavior, USB device count and recovery after disconnect. Classify each case as passed, failed, blocked or untested. Link evidence in [#52](https://github.com/nslks/slopstar/issues/52) and [#47](https://github.com/nslks/slopstar/issues/47).
