# Deployment targets

No published installation exists yet. The distribution goal is one versioned GHCR image with Docker Compose instructions for independent operators.

| Target | Access and verification |
| --- | --- |
| Private VPS | HTTPS, owner-controlled invitations and access revocation. Test from a separate phone before a gathering. |
| Local Docker | Keep access protection enabled unless the operator explicitly opts out on an isolated network. Verify phone access over trusted HTTPS. |

A phone sees its own localhost. A plain HTTP LAN address does not provide the secure context required for microphone access. See [browser requirements](https://developer.mozilla.org/en-US/docs/Web/API/MediaDevices/getUserMedia).

Before distribution, verify library and settings persistence across container recreation, confirm temporary guest links expire and document recovery and rollback. Builds on main must never publish a release or deploy automatically.
