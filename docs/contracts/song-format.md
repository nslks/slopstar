# Prepared song contract

The game consumes versioned JSON independently of worker libraries. This describes the required semantics. Field names, time units and a machine-readable schema must be agreed before the first producer ships.

| Group | Required meaning |
| --- | --- |
| Identity | Schema version, canonical video ID, title, artist and duration |
| Lyrics | Ordered original-language lines and syllables with synchronized intervals |
| Notes | Reference pitch, start, duration and golden status |
| Media | References to permitted, available resources |
| Provenance | Pipeline version and model identifiers and versions used per stage |

Use one documented playback time origin. Validate finite values, ordered intervals within duration, positive note lengths and valid references. Reject unsupported versions explicitly. Readers must distinguish schema compatibility from a newer model version. Resolve edited metadata consistently with the library. Keep player information out of this contract.

Test with synthetic boundary cases, missing references, invalid timestamps, unsupported versions and an older supported producer. Validate the same fixtures in Python and TypeScript.
