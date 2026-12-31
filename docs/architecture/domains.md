# Domain ownership

| Context | Owns | Exposes |
| --- | --- | --- |
| Library | Song identity, duplicate rules, editable metadata, deletion | Catalog views and playable references |
| Processing | Stage execution, retries, provenance and validation | Progress and validated artifact references |
| Settings | Persistent volume preferences | Validated values, changes and the resulting mix |
| Sounds | Interface cues and menu music | Playing a cue, switching the music |
| Phones | Invitations, guests and direct connections | Named inputs with their delay, places for phones |
| Session | Single controlling client and recovery | Acquisition, release and busy state |
| Gameplay | Players, assignments, round transitions and clock | Events and render snapshots |
| Scoring | Timing, difficulty, pitch comparison and bonuses | Per-player feedback and transient results |
| Audio | Input routing, pitch samples, monitoring and gaps | Per-input timestamped observations |

The API owns durable changes. The worker invokes processing use cases and reports completion through public boundaries. The library decides when an entry is playable. The browser owns gameplay, scoring and audio. React reads snapshots without duplicating domain rules. A settings change reaches audio through an application adapter. Keep player identities and scores out of persistence.
