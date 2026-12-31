# Local installation

SlopStar runs on one computer with Docker Compose 2.24 or newer. [ADR 0003](adr/0003-local-prototype.md) explains the scope. Give Docker at least 4 GB of memory and 15 GB of space. Preparing a song is faster with more processor cores.

No image is published yet, so build from a checkout:

```sh
git clone https://github.com/nslks/slopstar.git
cd slopstar
docker compose up --build --wait
```

Open <http://localhost:4040> on the same computer and allow microphones when you start a round. The first song also downloads about 2 GB of recognition models.

Three services run. `app` serves the page and the API, `worker` prepares songs, and `redis` passes jobs between them. Startup needs no domain, login or remote service. Internet is needed to build, for the models and for adding songs.

## Everyday tasks

| Task | Command |
| --- | --- |
| Stop | `docker compose down` |
| Start again | `docker compose up --wait` |
| Update | `git pull`, then `docker compose up --build --wait` |
| Show problems | `docker compose logs app worker` |
| Use another port | `SLOPSTAR_PORT=4041 docker compose up --wait` |
| Delete everything, including all songs | `docker compose down --volumes` |

## Phones

[Phones as microphones](phones.md) need one more service, which is off by default and reachable from your network.

## Data

Songs, volumes and models live in the Docker volume `slopstar_data`. They survive stopping, updating and recreating the containers. Results, names and voices are never stored, see [privacy and recovery](privacy.md).

Back up and restore while SlopStar is stopped:

```sh
docker run --rm -v slopstar_data:/data -v "$PWD:/backup" alpine tar czf /backup/slopstar.tar.gz -C /data .
docker run --rm -v slopstar_data:/data -v "$PWD:/backup" alpine tar xzf /backup/slopstar.tar.gz -C /data
```

An update can migrate the database, and older versions refuse a newer one. To go back, check out the old version and restore a backup from before the update.

## A second installation

Two installations on one computer need their own name and port. They share no data:

```sh
COMPOSE_PROJECT_NAME=slopstar-second SLOPSTAR_PORT=4041 docker compose up --build --wait
```

## Check that it is local

`docker compose ps` must show `127.0.0.1:4040` as the only published port, unless you started the service for phones. Replace the address with the one of your computer in the network. The first command answers, the second one fails:

```sh
curl http://localhost:4040/api/health
curl http://192.168.0.10:4040/api/health
```

Verified on 2026-12-31 on macOS with Apple Silicon and OrbStack. A second installation started empty, kept its volumes after its containers were recreated and left the first one untouched. The network address of the computer refused connections on both ports. This was tested on the computer itself, not from another device. Windows and Linux hosts are untested.

## Releases

Nothing has been published. The [Release workflow](../.github/workflows/release.yml) prepares the images `slopstar-app` and `slopstar-worker` for the GitHub container registry, each for Intel and ARM computers. It only starts by hand:

1. Choose Actions, Release, Run workflow and enter a version such as `1.0.0`. Without the publish option it only builds, which also works on branches.
2. With the publish option it pushes the images. This needs the owner's explicit decision, works on main only and never replaces an existing version.
3. After the first release, set both packages to public in their GitHub settings. Until then nobody else can pull them.

All other workflows may read the code only. A published version then runs without building:

```sh
SLOPSTAR_VERSION=1.0.0 docker compose --file compose.yaml --file compose.release.yaml up --wait
```

Public hosting is outside the first release. Builds on main never publish a release or deploy.
