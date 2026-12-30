# Prepared song contract

The game consumes versioned JSON independently of worker libraries. [Pydantic models](../../apps/api/src/slopstar_api/processing/song.py) define it for the producer and [parseSong](../../packages/game-engine/src/song.ts) checks it in the reader. Both run against the same [fixtures](../../packages/shared/fixtures/songs.json).

## Version 1

All times are whole milliseconds from the start of the video. Names use camel case. Unknown fields are rejected.

| Field | Meaning |
| --- | --- |
| `schemaVersion` | Always 1. Readers reject other versions explicitly. |
| `videoId`, `durationMs` | Canonical video ID and length of the video |
| `language` | Detected language of the lyrics, such as `en` |
| `lines[].syllables[]` | `text`, `startMs` and `endMs`. The first syllable of a new word starts with a space, so joining the texts gives the line. |
| `notes[]` | `startMs`, `endMs`, `pitch` as a MIDI number and `golden` |
| `media` | File names of `video`, `backing` and `vocals` next to the document. The video has no sound. |
| `provenance` | `pipelineVersion` and the name and version of the model per stage |

Syllables across all lines and notes among themselves are ordered, do not overlap and lie within the song. Every song has at least one line and one note. Gaps are instrumental parts.

Title and artist are not part of the document. The library owns them, so edits never require a new song file. Player information does not belong here either.

A newer model changes the provenance only. Raise `schemaVersion` for every change that an existing reader would reject or misread.
