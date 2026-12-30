# API contract

FastAPI and Pydantic define the HTTP boundary. Generate TypeScript types from the exported OpenAPI document during the build. Check the generated client against the current schema in CI. Keep transport types outside the game engine.

| Operation | Expected behavior |
| --- | --- |
| Read library or entry | Current metadata, availability, preparation state and progress |
| Submit URL | Return queued entry or existing identity for a duplicate |
| Edit, delete or retry | Validate the transition and explain active-playback conflicts |
| Read or update settings | Validate ranges and return effective values |
| Acquire or release session | Preserve one controller across competing tabs |
| Subscribe to SSE | Report changed entry, stage, status and optional measured progress |

Use REST for mutations and snapshots. On initial subscription and reconnect, reconcile with a fresh snapshot and handle duplicate or stale updates. Define SSE payloads separately and test them against the consumer. OpenAPI generation alone cannot guarantee event compatibility.

Specify exact paths, error shapes and ordering semantics with the first contract tests. Never expose absolute filesystem paths, raw exceptions, microphone samples or per-round scores.
