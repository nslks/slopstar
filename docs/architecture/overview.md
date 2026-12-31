# Local runtime

One laptop hosts three Docker Compose services. Only the application exposes a loopback endpoint. An optional fourth service lets [phones join](../adr/0015-phone-microphones.md) from the local network. The browser requests microphone permission directly. No microphone device mapping into Docker is required.

    Browser running React and the TypeScript game engine
       | REST commands and reads, SSE updates
       v
    Application serving Vite assets and FastAPI  ---> Redis (RQ jobs)
       |                                               |
       |                                               v
       +-------- local data directory <------------ Python worker

The worker and API run separately within one codebase. They use the same domain rules, persistence contracts and schema version. The worker can be unavailable while a prepared song plays, provided its source remains available. No VPS, remote worker credentials, or paid processing service is required by this design.

## Repository layout

The engine packages follow with their first feature.

| Path | Responsibility |
| --- | --- |
| apps/web | React shell, screens, API adapters, Canvas rendering and CSS |
| apps/api | FastAPI routes, application use cases, SQLAlchemy adapters and migrations |
| apps/worker | RQ execution and processing adapters |
| packages/game-engine | Pure TypeScript gameplay and scoring |
| packages/audio-engine | Browser audio adapters and pitch detection |
| packages/shared | Explicit cross-application contracts and generated types |
| docker and compose.yaml | Reproducible runtime and development tools |

Keep the game loop independent of network notifications and preparation. The [product specification](../product-spec.md) controls scope.
