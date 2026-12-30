# Architecture decision records

Read the product specification and relevant accepted records before changing behavior. Each record captures one durable decision and its trade-offs. Proposed records need owner review. A proposal does not authorize implementation.

| Record | Status |
| --- | --- |
| [0001 — One active session per instance](0001-single-session.md) | Partially superseded by 0003 |
| [0002 — YouTube as the only song input](0002-youtube-only.md) | Accepted |
| [0003 — Local Docker and USB first](0003-local-prototype.md) | Accepted |

Use sequential filenames such as `0004-short-title.md`. Include date, status, context, decision, alternatives, consequences, verification and related issues or sources. Link accepted decisions from affected documentation and issues. When a decision changes, add a new record and link both directions using the Superseded status. Keep historical reasoning intact. Track implementation progress in GitHub.
