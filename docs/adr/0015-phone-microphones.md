# ADR 0015 — Connect phones directly over an optional HTTPS page

Accepted · 2026-12-31 · Extends [ADR 0003](0003-local-prototype.md) · Related issues [#29](https://github.com/nslks/slopstar/issues/29), [#30](https://github.com/nslks/slopstar/issues/30), [#50](https://github.com/nslks/slopstar/issues/50)

## Context

[ADR 0003](0003-local-prototype.md) deferred phones, because browsers allow microphones on encrypted pages only and a phone cannot open the localhost of another computer. Guests should not install anything, and the game should stay free of outside services and cost.

## Decision

- Phones are opt-in. The Compose profile `phones` starts a separate server from the application image. It is the only service that the network can reach. The game itself stays on loopback.
- That server speaks HTTPS with a certificate it creates for the address of the computer. It serves one page and three requests to join. It has no songs, settings or files.
- An invitation is a random token in a QR code. It ends after 10 minutes, when a new one is made or when the dialog closes. It admits up to eight phones. The token follows the hash of the URL, so no request or log contains it.
- Each phone gets its own secret and exchanges one offer and one answer through Redis. After that, sound and messages travel directly between both browsers by WebRTC, encrypted, without STUN or TURN.
- The page asks for answers by polling. Safari on iOS is known to refuse WebSockets to servers with an unknown certificate, even after the visitor accepted the page.
- A phone enters the game as another input of the context `microphones`. Analysis, scoring and the pause on loss are the same as for USB.
- Phones report every second. After three seconds of silence the game treats them as lost. The state that browsers report is too slow, and a locked phone may look connected.
- Phone voices are not played through the speakers. They arrive too late to be pleasant next to the real voice.
- The delay of a phone is estimated from half the round trip, the jitter buffer and 40 ms for recording and encoding. Readings are moved back by that amount before scoring.

## Alternatives and consequences

| Alternative | Reason against it |
| --- | --- |
| Hosted page and signaling | Needs a domain, an outside service and internet during the game |
| Tunnel | Exposes the computer to the internet |
| Certificate from a private authority | Every guest would have to install it |
| Sending samples through the application | Voices would pass the server, with more delay |

Guests see a certificate warning once and have to continue. This is the price of a setup without a domain. It also trains a habit that is wrong elsewhere, so the dialog explains the reason.

Phones and the computer must reach each other. Guest networks that isolate devices will not work, and there is no relay. Anyone in the network can open the join page, but cannot join without the current code.

## Verification

Join, sing, vanish, return, leave and get removed with two phones in a second browser engine. Try an old invitation, a ninth guest, a full game, a foreign secret and a blocked microphone. Confirm that the server for phones answers no other path and that the game refuses the network address.

Real phones, Wi-Fi and the certificate warning on iOS and Android are [not verified](../phones.md#not-tested-yet).
