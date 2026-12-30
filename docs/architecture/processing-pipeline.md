# Processing pipeline

[ADR 0002](../adr/0002-youtube-only.md) limits input to a YouTube URL. Check source availability and permissions before any operation. Mark unsupported paths explicitly. Never assume a URL authorizes storage, extraction or transcription. Use authorized test fixtures for independent capability tests.

| Stage | Required output or failure |
| --- | --- |
| Identify | Canonical video ID and editable metadata, or input error |
| Check source | Available authorized operations, or a clear reason to stop |
| Separate where permitted | References to permitted backing and vocal material, or unsupported |
| Resolve and align lyrics | Original-language lines and timed syllables, or missing alignment |
| Extract pitch | Timed reference targets, or insufficient signal |
| Assemble | Candidate [song document](../contracts/song-format.md) with provenance |
| Validate and publish | Consistent, available references and a ready entry, or a failed attempt |

Keep VocalSeparator, LyricsProvider, LyricsAligner and PitchExtractor replaceable. Compare adapters on the same permitted inputs before selecting models.

Report stage names whenever a reliable percentage is unavailable. Reuse an intermediate only if retention is allowed and input, stage configuration and model versions still match. Invalidate affected downstream results. Distinguish incomplete temporary files from valid checkpoints.

Retry transient failures at most three times after the initial attempt. Surface permanent errors immediately. Recover interrupted jobs at startup without resetting the retry budget. Offer manual retry and remove abandoned files. Do not reprocess a completed song on a model upgrade without an explicit request.
