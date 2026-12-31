# Domain ownership

| Context | Owns | Exposes | Code |
| --- | --- | --- | --- |
| Library | Song identity, duplicate rules, editable metadata, deletion | Catalog views and playable references | `library` in API and web |
| Processing | Stage execution, retries, provenance and validation | Progress and validated artifact references | `processing` in the API, `apps/worker` |
| Settings | Persistent volume preferences | Validated values, changes and the resulting mix | `settings` in API and web |
| Sounds | Interface cues and menu music | Playing a cue, switching the music | `sounds` in web |
| Phones | Invitations, guests and direct connections | Named inputs with their delay, places for phones | `phones` in API and web |
| Session | Single controlling client and recovery | Acquisition, release and busy state | `session` in API and web |
| Gameplay | Singers, their places and inputs, round transitions and clock | Events and render snapshots | `playing` in web, `round.ts` in the game engine |
| Scoring | Timing, difficulty, pitch comparison and bonuses | Per-singer feedback and transient results | Game engine |
| Audio | Input routing, pitch samples, monitoring and gaps | Per-input timestamped observations | `microphones` in web |

The API owns durable changes. The worker invokes processing use cases and reports completion through public boundaries. The library decides when an entry is playable. The browser owns gameplay, scoring and audio. React reads snapshots without duplicating domain rules. A settings change reaches audio through an application adapter. Keep the identity of singers and scores out of persistence.
