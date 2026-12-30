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

## Library

| Request | Result |
| --- | --- |
| `POST /api/library/preview` | Video ID with a suggested title and artist. `suggestion` is null when YouTube reports nothing. `existing` holds the entry if the video is already in the library. |
| `POST /api/library/entries` | 201 with the queued entry, or 200 with the unchanged existing entry |
| `POST /api/library/entries/{videoId}/retry` | 202 with the entry queued again, 404 with `unknown_entry`, or 409 with `not_failed` |
| `GET /api/library/entries` | All entries, newest first |
| `GET /api/library/entries/{videoId}` | One entry, or 404 with `unknown_entry` |

Links to anything other than one YouTube video return 400 with `invalid_link`. Title and artist are required, trimmed and limited to 200 characters. JSON names use camel case.

The preview asks YouTube's public oEmbed endpoint for the title and channel. It sends the video ID only. Private, removed and non-embeddable videos yield no suggestion, so the user enters both names.

A failed entry explains itself with a code in `error`:

| Code | Meaning |
| --- | --- |
| `interrupted` | The worker stopped during the job on every attempt |
| `network_error` | YouTube could not be reached or refused repeatedly |
| `source_unavailable` | The video is private, removed, restricted, live or has no usable format |
| `source_too_long` | The video is longer than 20 minutes |
| `unsupported` | This version cannot prepare the song further. Currently every retrieved song ends here. |
| `internal_error` | Unexpected failure. The worker log has the details. |

## Conventions

Use REST for mutations and snapshots. On initial subscription and reconnect, reconcile with a fresh snapshot and handle duplicate or stale updates. Define SSE payloads separately and test them against the consumer. OpenAPI generation alone cannot guarantee event compatibility.

Specify paths, error shapes and ordering for further operations with their first contract tests. Never expose absolute filesystem paths, raw exceptions, microphone samples or per-round scores.
