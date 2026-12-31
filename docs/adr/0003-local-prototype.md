# ADR 0003 — Local Docker and USB first

Accepted · 2026-12-30 · Supersedes the access and phone assumptions in [ADR 0001](0001-single-session.md). Extended by [ADR 0015](0015-phone-microphones.md) for optional phones.

## Context

A small shared VPS has little headroom for media processing. Moving only the worker onto a laptop adds job transport, machine credentials and recovery across two hosts. The immediate goal is a single computer that can run a karaoke evening.

## Decision

Run the web app, API and preparation worker on the same computer. Use one Compose startup and keep any persistent data local. The main browser owns playback, audio, pitch detection, scoring and rendering. Publish the UI and API only on loopback. Keep one active game per installation. Omit accounts, invitations and remote access. The first release supports one to four USB microphones. YouTube still requires internet and [the media feasibility review](0002-youtube-only.md).

## Alternatives and consequences

USB capture on localhost avoids phone pairing. A phone opening the laptop’s plain HTTP LAN address lacks the [secure context required for microphone capture](https://developer.mozilla.org/en-US/docs/Web/API/MediaDevices/getUserMedia). Its localhost points to the phone itself. A QR code changes neither fact.

A trusted local HTTPS setup could add certificate or router work. A hosted phone page with WebRTC signaling would add an external dependency, and direct connections may fail on isolated Wi-Fi. Neither approach is selected. [Issue 50](https://github.com/nslks/slopstar/issues/50) preserves the investigation for later. The current release needs no signaling service.

## Verification

Start on a clean laptop with Docker. Confirm local access without login, no LAN exposure, and rejection of a second game. Test independent USB capture with one, two and four singers, unplug and reconnect a device, then measure timing while local preparation runs. Record hardware, resource use and limitations before claiming support.
