# ADR 0014 — Hold the session with a lease in memory

Accepted · 2026-12-31 · Related issues [#22](https://github.com/nslks/slopstar/issues/22), [#26](https://github.com/nslks/slopstar/issues/26)

## Context

[ADR 0001](0001-single-session.md) and [ADR 0003](0003-local-prototype.md) allow one active session. The specification left open how a session recovers when its tab disappears.

## Decision

- Each page load gets a random client ID and claims control when it opens. The claim names the song in play.
- A claim lasts 15 seconds. The tab renews it every 5 seconds and releases it when it closes.
- Another tab shows a notice, asks again every 5 seconds and takes over as soon as the claim is gone.
- The claim lives in the memory of the single application process. After a restart the first tab that asks takes over.
- An entry cannot be deleted while the claim names its song.

## Alternatives and consequences

A browser lock through the Web Locks API works within one browser only. A claim in SQLite would survive restarts, but a claim is worthless after 15 seconds anyway. A button to take over by force would allow a second tab to end a round by accident.

A tab that crashes blocks others for up to 15 seconds. A computer that sleeps longer loses control only if another tab asks.

## Verification

Race many claims, expire and renew them with a controlled clock, release from the wrong tab, and close the controlling tab in a browser.
