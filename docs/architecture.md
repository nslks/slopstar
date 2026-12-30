# Architecture

The [overview](architecture/overview.md) describes the accepted design. The stack is selected and the three services start. Features and measurements are pending.

| Topic | Guidance |
| --- | --- |
| Ownership | [Domains](architecture/domains.md) and [dependency rules](architecture/dependency-rules.md) |
| State | [Data flow](architecture/data-flow.md) and [API contract](contracts/api.md) |
| Song preparation | [Pipeline](architecture/processing-pipeline.md) and [song format](contracts/song-format.md) |
| Playback | [Audio engine](architecture/audio-engine.md) and [round behavior](game-mechanics.md) |
| Delivery | [Development](development.md), [testing](testing.md) and [deployment](deployment.md) |

Use the [decision index](adr/README.md) for rationale. The [first epic](https://github.com/nslks/slopstar/issues/1) gates dependent features. Record permitted source operations, conversion quality, laptop resource contention and real USB timing separately. Success on isolated fixtures cannot establish YouTube support.
