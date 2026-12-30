# Local installation target

The first release targets a single computer with Docker Compose. No published image is available yet. Build and start from a checkout as described in [development](development.md). [ADR 0003](adr/0003-local-prototype.md) explains the scope.

1. Start the complete installation together. Keep the API, worker and storage private to the installation. Expose browser endpoints only on the host loopback interface.
2. Open the game on localhost and grant USB microphone permission to the browser. Confirm a second device on the LAN cannot reach it. The application has no login, so use a trusted computer.
3. Check internet access for YouTube. Test concurrent playback and local processing. Verify that recreating containers retains the library and settings and discards results and live audio.

Public hosting and phone pairing are outside the first release. Document recovery and rollback before distribution. Builds on main must never publish a release or deploy automatically.
