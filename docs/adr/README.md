# Architecture decision records

Read the product specification and relevant accepted records before changing behavior. Each record captures one durable decision and its trade-offs. Proposed records need owner review. A proposal does not authorize implementation.

| Record | Status |
| --- | --- |
| [0001 — One active session per instance](0001-single-session.md) | Partially superseded by 0003 |
| [0002 — YouTube as the only song input](0002-youtube-only.md) | Accepted |
| [0003 — Local Docker and USB first](0003-local-prototype.md) | Accepted |
| [0004 — Use a modular monolith in one repository](0004-modular-monolith.md) | Accepted |
| [0005 — Separate interactive work from preparation](0005-local-runtime.md) | Accepted |
| [0006 — Use REST, SSE and generated types](0006-api-contracts.md) | Accepted |
| [0007 — Drive a browser engine from playback time](0007-browser-engine.md) | Accepted |
| [0008 — Version prepared data independently from the worker](0008-song-pipeline.md) | Accepted |
| [0009 — Use the same Docker checks locally and in CI](0009-quality.md) | Accepted |
| [0010 — Desktop compatibility and reproducible experiments](0010-compatibility.md) | Accepted |
| [0011 — Retrieve YouTube media locally with yt-dlp](0011-local-media-retrieval.md) | Accepted |
| [0012 — Prepare songs with Demucs, Whisper and SwiftF0](0012-preparation-models.md) | Accepted |
| [0013 — Score hit time per note](0013-scoring.md) | Accepted |
| [0014 — Hold the session with a lease in memory](0014-session-lease.md) | Accepted |
| [0015 — Connect phones directly over an optional HTTPS page](0015-phone-microphones.md) | Accepted |

Use sequential filenames such as `0016-short-title.md`. Include date, status, context, decision, alternatives, consequences, verification and related issues or sources. Link accepted decisions from affected documentation and issues. When a decision changes, add a new record and link both directions using the Superseded status. Keep historical reasoning intact. Track implementation progress in GitHub.
