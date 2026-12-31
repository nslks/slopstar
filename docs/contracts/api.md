# API contract

FastAPI and Pydantic define the HTTP boundary. Generate TypeScript types from the exported OpenAPI document during the build. Check the generated client against the current schema in CI. Keep transport types outside the game engine.

| Operation | Expected behavior |
| --- | --- |
| Read library or entry | Current metadata, availability, preparation state and progress |
| Submit URL | Return queued entry or existing identity for a duplicate |
| Edit, delete or retry | Validate the transition and explain active-playback conflicts |
| Read or update settings | Validate ranges and return effective values |
| Claim or release session | Preserve one controller across competing tabs |
| Subscribe to SSE | Send the whole library at first and after each change |

## Library

| Request | Result |
| --- | --- |
| `POST /api/library/preview` | Video ID with a suggested title and artist. `suggestion` is null when YouTube reports nothing. `existing` holds the entry if the video is already in the library. |
| `POST /api/library/entries` | 201 with the queued entry, or 200 with the unchanged existing entry |
| `POST /api/library/entries/{videoId}/retry` | 202 with the entry queued again, 404 with `unknown_entry`, or 409 with `not_failed` |
| `PATCH /api/library/entries/{videoId}` | The entry with a corrected `title` and `artist`, or 404. Works in every state. |
| `DELETE /api/library/entries/{videoId}` | 204 after deleting the entry and its files, 404, or 409 with `now_playing` |
| `GET /api/library/entries` | All entries, newest first |
| `GET /api/library/entries/{videoId}` | One entry, or 404 with `unknown_entry` |

`GET /api/library/events` is a Server-Sent Events stream. Each event is named `entries`, and its data equals the response of `GET /api/library/entries`. The first event arrives immediately, later ones within about half a second of a change. The generated `Entry` type therefore covers both, and a test compares the two payloads.

Links to anything other than one YouTube video return 400 with `invalid_link`. Title and artist are required, trimmed and limited to 200 characters. JSON names use camel case.

The preview asks YouTube's public oEmbed endpoint for the title and channel. It sends the video ID only. Private, removed and non-embeddable videos yield no suggestion, so the user enters both names.

`GET /api/songs/{videoId}` returns the [prepared song](song-format.md) of a ready entry. `GET /api/songs/{videoId}/{name}` serves the media files that the document names and supports range requests. It also serves the still picture `cover.jpg`, which songs from early versions lack.

Deleting an entry during preparation ends its job at the next progress report. `durationMs` is known once a song is ready.

A failed entry explains itself with a code in `error`:

| Code | Meaning |
| --- | --- |
| `interrupted` | The worker stopped during the job on every attempt |
| `network_error` | YouTube could not be reached or refused repeatedly |
| `source_unavailable` | The video is private, removed, restricted, live or has no usable format |
| `source_too_long` | The video is longer than 20 minutes |
| `model_unavailable` | The recognition models could not be downloaded |
| `no_vocals` | No singing was found |
| `out_of_memory` | Docker ended a model for lack of memory |
| `internal_error` | Unexpected failure. The worker log has the details. |

## Session

`PUT /api/session` with `clientId` and `videoId` claims or renews control for 15 seconds and returns 204, or 409 with `session_busy`. `videoId` is null outside a round. `POST /api/session/release` with `clientId` gives control up. [ADR 0014](../adr/0014-session-lease.md) explains the rules.

## Settings

`GET /api/settings/sound` returns all volumes in percent and two switches. `PUT /api/settings/sound` replaces them and rejects unknown fields and values outside 0 to 100 with 422. Damaged stored values fall back to the defaults. Microphones are numbered places without names.

## Phones

`GET /api/phones` tells whether the optional service runs. `POST /api/phones/invitation` returns a URL, its QR code and the lifetime in seconds, or 503 `phones_unavailable`. `DELETE` ends it. `POST /api/phones/offers/take` returns each offer once, `PUT /api/phones/guests/{id}/answer` replies, `DELETE /api/phones/guests/{id}` removes a phone. Unknown guests get 404 `invalid_guest`. If Redis is down, the answer is 503 `queue_unavailable`.

The separate HTTPS server accepts `POST /guest/join`, `/guest/offer` and `/guest/answer` only. These are not in the generated types. It refuses old invitations and unknown guests with 403, a ninth guest with 409 and large bodies with 413.

## Access

Every request needs a local host name, otherwise it returns 400 with `invalid_host`. Changes that carry the origin of another website return 403 with `foreign_origin`. No response allows other websites to read, load or embed it.

## Conventions

Use REST for mutations and snapshots. Complete events make updates independent of order and delivery. A client replaces its state with each event and needs no other reconciliation.

Specify paths, error shapes and ordering for further operations with their first contract tests. Never expose absolute filesystem paths, raw exceptions, microphone samples or per-round scores.
