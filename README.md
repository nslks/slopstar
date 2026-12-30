# SlopStar

A local browser karaoke game for private gatherings. Choose a song in a Y2K jukebox, connect up to four USB microphones and sing the same melody on one shared screen.

The goal is to run the game and song preparation on one computer with Docker. The first release targets localhost without accounts. [Phone microphones are deferred](docs/adr/0003-local-prototype.md).

**Early development.** Songs can be added and downloaded. There is no playable game or published image yet. [ADR 0011](docs/adr/0011-local-media-retrieval.md) plans local retrieval with yt-dlp. YouTube generally prohibits downloads without permission, and a video URL grants no rights. You are responsible for the songs you add.

## Run it

You need Docker with Compose 2.24 or newer.

```sh
docker compose up --build --wait
```

Open <http://localhost:4040>. You can add songs by YouTube link and follow their preparation. They cannot be played yet. Stop everything with `docker compose down`.

## Start here

- Read the [approved product specification](docs/product-spec.md) and [glossary](GLOSSARY.md).
- Explore [gameplay](docs/game-mechanics.md), [design](docs/design.md) and [architecture](docs/architecture.md).
- Follow the [decision records](docs/adr/README.md) and the [GitHub backlog](https://github.com/nslks/slopstar/issues).
- For contributions, read [CONTRIBUTING](CONTRIBUTING.md), [AGENTS](AGENTS.md) and [development](docs/development.md).
- Review the [deployment goals](docs/deployment.md) before planning an installation.

The [MIT license](LICENSE) covers this project's code and documentation. Music, videos and lyrics require their own permissions.
