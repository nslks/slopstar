# SlopStar

A local browser karaoke game for private gatherings. Choose a song in a Y2K jukebox, connect up to four USB microphones and sing the same melody on one shared screen.

The goal is to run the game and song preparation on one computer with Docker. The first release targets localhost without accounts. [Phones can join as microphones](docs/phones.md) as an optional experiment.

**Early development.** One to four people can add songs, sing them with live feedback and see their results. No image is published yet. It has been tested with simulated microphones, but not yet with several real ones.

Songs come from YouTube through [local retrieval with yt-dlp](docs/adr/0011-local-media-retrieval.md). YouTube generally prohibits downloads without permission, and a video URL grants no rights. You are responsible for the songs you add.

## Run it

You need Docker with Compose 2.24 or newer, 4 GB of memory for it and 15 GB of space.

```sh
docker compose up --build --wait
```

Open <http://localhost:4040> and add a song by YouTube link. Preparation takes a few minutes, the first one longer because it downloads the models. Then choose Play. Stop everything with `docker compose down`. Your songs stay.

See [the installation guide](docs/deployment.md) for updates, backups and a second installation, and [privacy and recovery](docs/privacy.md) for what is stored.

## Start here

- Read the [approved product specification](docs/product-spec.md) and [glossary](GLOSSARY.md).
- Explore [gameplay](docs/game-mechanics.md), [design](docs/design.md) and [architecture](docs/architecture.md).
- Follow the [decision records](docs/adr/README.md) and the [GitHub backlog](https://github.com/nslks/slopstar/issues).
- For contributions, read [CONTRIBUTING](CONTRIBUTING.md), [AGENTS](AGENTS.md) and [development](docs/development.md).

The [MIT license](LICENSE) covers this project's code and documentation. Music, videos and lyrics require their own permissions.
