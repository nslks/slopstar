# Architecture review

[ADR 0001](adr/0001-single-session.md) sets the session boundary. The owner has approved the product baseline. The implementation stack is undecided.

| Decision | Evidence needed |
| --- | --- |
| Media boundary | [Allowed YouTube operations](https://github.com/nslks/slopstar/issues/17), source loss and availability of authorized reference data |
| Work placement | Compare browser, host and worker costs using concurrent preparation and playback measurements |
| Audio path | Measure phone and USB latency, jitter, feedback and synchronization on a shared timeline |
| Session authority | Simultaneous acquisition, abandoned session recovery, guest expiry and owner recovery |
| Storage | Separate durable library data and settings from transient audio and results |
| Rendering | Compare TV readability, video player constraints and frame stability at four lanes |

Discuss the architecture before writing application code. Record assumptions to test, then refine technical issues. A feasibility result on authorized fixtures alone cannot settle YouTube support. Record decisions in the [ADR index](adr/README.md).
