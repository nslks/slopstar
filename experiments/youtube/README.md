# YouTube-only feasibility review

[Issue 17](https://github.com/nslks/slopstar/issues/17) · 2026-12-30 · Documentation review, no video requests, playback tests or downloads.

**Outcome — blocked for the combined requirements.** The standard player can play an eligible video. A URL alone cannot supply the adjustable backing and original vocal stems, timed lyrics and note targets required for a scored round. Do not mark an entry ready solely because it embeds. Keep [ADR 0002](../../docs/adr/0002-youtube-only.md) in force pending owner review.

## Reproduce the availability review

Open the [IFrame API reference](https://developers.google.com/youtube/iframe_api_reference#onError). Compare the documented player states and error codes below. These are expected outcomes from the API contract, not live observations.

| Input condition | Expected signal | Application consequence proposed for review |
| --- | --- | --- |
| Public, embedding allowed, playable for this viewer | Actual PLAYING state after user action | Confirms playback only. Player initialization alone proves nothing about scoring. |
| Private to this viewer | 100 when unavailable | Show unavailable and allow a later retry. |
| Removed | 100 | Same error as private. Never infer permanent deletion. |
| Owner forbids embedding | 101 or 150 | Explain that embedded playback is unavailable. Do not substitute another source. |
| Missing client identification | 153 | Check HTTP Referer or equivalent client identity before classifying a song as unavailable. |
| Autoplay blocked | onAutoplayBlocked | Offer explicit play. Do not mark the source lost. |

For Q79, no continued playback guarantee is possible. Keep user-owned library state distinct from API metadata and availability. Never silently delete an entry, reuse a cached video or swap its ID. Owner review is required for the final unavailable-song behavior.
