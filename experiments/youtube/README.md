# YouTube-only feasibility review

[Issue 17](https://github.com/nslks/slopstar/issues/17) · 2026-12-30 · Documentation review, no video requests, playback tests or downloads.

**Outcome — blocked for the combined requirements.** The standard player can play an eligible video. A URL alone cannot supply the adjustable backing and original vocal stems, timed lyrics and note targets required for a scored round. Do not mark an entry ready solely because it embeds. [ADR 0011](../../docs/adr/0011-local-media-retrieval.md) later chose a different media path. This review remains the record for the embedded player and API.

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

## Check each capability

Review the linked sections alongside [the product baseline](../../docs/product-spec.md). Recheck the policies before implementation. This review covers the standard API path and assumes no special permissions.

| Requirement | Finding and boundary |
| --- | --- |
| Preview after focus | Conditional. The [player requirements](https://developers.google.com/youtube/terms/required-minimum-functionality) specify a minimum 200 × 200 viewport, more than half visible before autoplay and at most one autoplaying player. Use an explicit preview action if automatic playback is unavailable. Never run a hidden audio preview. |
| Lyrics and lanes | [Overlays and frames](https://developers.google.com/youtube/terms/required-minimum-functionality#overlays-and-frames) prohibit covering the player or controls. Reserve separate space. This grants no rights to lyrics, charts or synchronization. |
| Playback clock | [getCurrentTime](https://developers.google.com/youtube/iframe_api_reference#getCurrentTime) gives seconds. No sample-accurate synchronization guarantee. Buffering and ads require separate timing evaluation. Preserve ads, controls and attribution. |
| Independent volume | [setVolume](https://developers.google.com/youtube/iframe_api_reference#setVolume) applies to the whole player. [Developer policies III.I](https://developers.google.com/youtube/terms/developer-policies) prohibit isolating or modifying the media and applying alternate tracks. The 25% vocal setting with full backing is blocked. |
| Automatic lyrics and notes | [Caption downloads](https://developers.google.com/youtube/v3/docs/captions/download) require caption editing rights. A public URL is insufficient. No documented raw audio or scoring chart interface exists in the player. Review III.E.4 restrictions on derived data. No authorized independent chart source has been established. |
| Storage and source loss | [Developer policies III.E.1 and III.I](https://developers.google.com/youtube/terms/developer-policies) preclude the assumed archive without prior written permission and prohibit fetching the media outside the API. Local processing does not remove these restrictions. |
| Library metadata | Review III.E.4 for retention and refresh. Refresh or delete limited non-authorized API data within 30 calendar days. Preserve [YouTube presentation](https://developers.google.com/youtube/terms/developer-policies-guide). Keep user labels visibly distinct from source titles and thumbnails. |

## Decision needed

The full YouTube-only path fails the current gate. A different media source or a change to the required mix and source of licensed game data needs owner approval. Neither is assumed. Continue isolated USB tests and permitted fixture benchmarks only. Do not equate pitch detection on microphone inputs with a reference melody for scoring.
