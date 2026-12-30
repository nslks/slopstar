# Architecture review

[ADR 0003](adr/0003-local-prototype.md) keeps the game on one computer. Organize web, API and worker in one monorepo. The browser handles live gameplay and USB audio. The API manages the library, settings and single session. A local worker prepares songs in the background. Prefer self-hosted open-source tools without paid services. Frameworks, storage and packaging remain open.

| Decision | Evidence needed |
| --- | --- |
| Media boundary | [Allowed YouTube operations](https://github.com/nslks/slopstar/issues/17), source loss and availability of authorized reference data |
| Work placement | Measure local worker contention using concurrent preparation and playback measurements |
| Audio path | Measure USB latency, jitter, feedback and synchronization on a shared timeline |
| Session authority | Competing tabs and abandoned local sessions |
| Storage | Separate durable library data and settings from transient audio and results |
| Rendering | Compare TV readability, video player constraints and frame stability at four lanes |

Discuss the architecture before writing application code. Record assumptions to test, then refine technical issues. A feasibility result on authorized fixtures alone cannot settle YouTube support. Record decisions in the [ADR index](adr/README.md).
