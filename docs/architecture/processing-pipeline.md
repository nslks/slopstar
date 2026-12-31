# Processing pipeline

[ADR 0002](../adr/0002-youtube-only.md) limits input to a YouTube URL. [ADR 0011](../adr/0011-local-media-retrieval.md) defines retrieval and its limits. Check source availability before any operation. Mark unsupported paths explicitly. A URL grants no media rights. Use authorized test fixtures for independent capability tests.

| Stage | Required output or failure |
| --- | --- |
| Identify | Canonical video ID and editable metadata, or input error |
| Check source | Available authorized operations, or a clear reason to stop |
| Retrieve | Local video and audio through the MediaSource adapter, or a clear failure |
| Separate | References to backing and vocal material, or a clear failure |
| Resolve and align lyrics | Original-language lines and timed syllables, or missing alignment |
| Extract pitch | Timed reference targets, or insufficient signal |
| Assemble | Candidate [song document](../contracts/song-format.md) with provenance |
| Validate and publish | Consistent, available references and a ready entry, or a failed attempt |

Keep MediaSource, VocalSeparator, LyricsProvider, LyricsAligner and PitchExtractor replaceable. Compare adapters on the same permitted inputs before selecting models.

Retrieval uses yt-dlp with ffmpeg and Deno in the worker image. It selects H.264 up to 1080p with AAC sound, or a direct MP4 file, because every target browser plays them. Each job works in its own folder below `temporary/`. Automatic retries reuse completed files. The folder disappears with the job.

[ADR 0012](../adr/0012-preparation-models.md) defines the models. Each runs in its own process through `slopstar_worker.models`, so a crash or a lack of memory ends one stage and not the worker. Completed stages leave a marker with the versions of their model and of the models before it. Automatic retries skip a stage only if these versions are unchanged. After an update, a waiting retry repeats the changed model and those that read its output. Finished songs stay as they are.

Preparation starts only with 6 GB of free space, which covers the longest video, its uncompressed sound and the models.

A finished song moves into `songs/<video ID>/` in one step. Reconciliation removes folders whose entry no longer exists.

Report stage names whenever a reliable percentage is unavailable. Reuse an intermediate only if retention is allowed and input, stage configuration and model versions still match. Invalidate affected downstream results. Distinguish incomplete temporary files from valid checkpoints.

Retry transient failures at most three times after the initial attempt, after 15 seconds, 1 minute and 5 minutes. An interruption counts as a transient failure. Surface permanent errors immediately. Recover interrupted jobs at startup without resetting the retry budget. Offer manual retry and remove abandoned files. Do not reprocess a completed song on a model upgrade without an explicit request.
