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

For tests with real hardware, record computer, browser, interface, sample rate, device count, actual latency, drift, frame times and dropouts. Repeat idle and during processing. Mark untested cases explicitly. Track 60 FPS at 1080p as a target until a reference setup is measured.

PR checks cover formatting, lint, types, unit, component, integration and architecture tests, domain coverage, frontend build and Docker builds. Record reproducible E2E and hardware evidence for relevant changes. Required checks must pass before merge. The [Check workflow](../.github/workflows/check.yml) runs `make check` and starts the built application. That includes the architecture checks and the domain coverage. The browser tests run next to it, one job per browser.

## Browser tests

`make -j3 e2e` runs `apps/e2e` in Chromium, Firefox and WebKit side by side, `make e2e-firefox` in one of them. Each browser gets its own application with generated songs and no internet access. Screenshots, and traces of failures, land in `test-results`.

Oscillators replace the microphones. They follow the melody of the playing song in tune, an octave lower, three semitones off, with a second quieter voice, or not at all. The signal passes through the same analysis and scoring as a real microphone. This shows that independent voices, gaps, octaves and interruptions are scored correctly. It says nothing about USB hardware, rooms or loudspeakers.

The songs use VP9 and Opus, because the test browsers lack H.264 and AAC. Firefox needs a sound output to run any audio graph, so the test image offers a silent one.

## Desktop compatibility

Target broad desktop support. "Simulated" means that the automated rounds pass with oscillators instead of microphones. No combination has been tested with real microphones yet.

| Host | Browser | State on 2026-12-31 |
| --- | --- | --- |
| macOS, Apple Silicon | Chrome, Edge, Firefox, Safari | Untested. The Docker installation on this host is verified |
| Windows | Chrome, Edge, Firefox | Untested, including the Docker installation |
| Linux, ARM and Intel | Chromium 158 | Simulated |
| Linux, ARM and Intel | Firefox 159 | Simulated |
| Linux, ARM and Intel | WebKit 27.2 of Playwright, related to Safari but not the same | Simulated |
| Linux | Chrome, Edge | Untested |

For each run, record the commit, OS, CPU architecture, browser version, permission outcome, playback and scoring behavior, USB device count and recovery after disconnect. Classify each case as passed, failed, blocked or untested.

## Check with real microphones

This needs about 15 minutes, one to four USB microphones and loudspeakers. Open a prepared song in the browser under test.

1. Allow microphones in the lobby. Every device appears once, and speaking into one moves only its own meter.
2. Unplug a microphone in the lobby and plug it in again. The entry shows Disconnected, then Try again brings it back.
3. Listen to your own voice through the speakers. Note the delay that the lobby shows and whether it disturbs you. Move the microphone towards the speaker until it whistles. It must fall silent after about two seconds.
4. Sing a verse in tune, then hum it an octave lower, then stay silent. The first two score, the last one does not. If silence scores, the speakers reach the microphone. Lower the music or note the distance.
5. Sing with two, three and four people. Each lane follows only its own singer. A voice that also colors a neighboring lane is bleed.
6. Unplug one microphone during the song. The round pauses. Reconnect and resume, then repeat it and continue without the singer.
7. Add another song so that it is prepared during a round. Watch for stutters in video, sound and lanes.

Report the results in a new issue. Record no voices.
