# ADR 0011 — Retrieve YouTube media locally with yt-dlp

Proposed for owner review · 2026-12-30 · Related issues [#1](https://github.com/nslks/slopstar/issues/1), [#18](https://github.com/nslks/slopstar/issues/18), [#23](https://github.com/nslks/slopstar/issues/23)

## Context

[The policy review](../../experiments/youtube/README.md) shows that the embedded player and the official API cannot deliver separate vocals, timed lyrics or note targets. YouTube stays the only song input under [ADR 0002](0002-youtube-only.md). The owner declined local file import and asked to use the approach of an earlier private project, which fetched the media with yt-dlp and prepared it locally.

## Decision

- The worker fetches video and audio for a URL that the local user submits, using yt-dlp, and prepares them on the same computer.
- The game plays the local copy in its own player. It does not use the embedded YouTube player or its API.
- Fetched and derived media stay in the local data root and disappear with the library entry. The application never uploads, shares or publishes them.
- Do not circumvent DRM and do not use account cookies or logins. Report private, removed, restricted or protected videos as failed.
- Retrieval sits behind a replaceable MediaSource adapter.
- Tests, CI and agents use generated fixtures only. Images and the repository contain no third-party media.

## Alternatives and consequences

The embedded player fits YouTube's rules but cannot support the core game. Finished karaoke videos lack adjustable vocals and note targets. File import was declined.

YouTube's terms generally prohibit downloads without permission from YouTube or the rights holder. Private use does not remove that restriction. This decision does not grant permission. Whoever runs an instance is responsible for the rights to the songs they add, and the README must say so before the first release. YouTube changes can break retrieval at any time, so yt-dlp needs regular updates.

A prepared song remains playable after its source disappears, which answers Q79 for this path.

## Verification

Test the adapter against a local HTTP server with generated media. Cover success, cancelled and failed transfers, unavailable sources and full removal on deletion.
