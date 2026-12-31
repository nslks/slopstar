# Development

Start with the [first epic](https://github.com/nslks/slopstar/issues/1). Read the child issue and its blockers before starting. The architecture baseline is accepted. All tooling runs in Docker. Nothing needs to be installed on the host except Docker with Compose 2.24 or newer. Make is optional.

For documentation changes, check local Markdown links, verify references against accepted ADRs and run `git diff --check` before staging or `git diff --cached --check` after staging. For research, state permissions, fixture provenance, reproduction steps, environment, measurements and limitations. Keep raw media and private details out of Git.

## Start, check and stop

| Task | Command |
| --- | --- |
| Run the built application | `docker compose up --build --wait` |
| Develop with reload | `make dev` |
| Check health | `curl http://localhost:4040/api/health` |
| Stop either setup | `make stop` |

Both setups use <http://localhost:4040>, so run one at a time. The port is bound to 127.0.0.1 only. The health response reports `queue` and `worker`. A stopped worker shows as unavailable at once, a crashed one after at most 45 seconds.

In development, changes in `apps/web/src` and `apps/api/src` reload automatically. Restart the worker after changing its code. Rebuild by running `make dev` again after changing dependencies or files outside the source folders.

## Local data

The built application and the development setup keep separate data in the volumes `slopstar_data` and `slopstar-dev_data`. Both survive `docker compose down` and `make clean`. Only `docker compose down --volumes` deletes them permanently.

Add a numbered file in `apps/api/src/slopstar_api/migrations/versions` for each schema change. Never edit a migration that has been merged. Tests compare the migrated schema with the models.

## Retrieval

Automated tests and agents never contact YouTube. Retrieval tests use generated media on a local server, and their network has no internet access. YouTube changes regularly break older yt-dlp versions. If songs suddenly fail with `source_unavailable`, check the worker log and update yt-dlp first.

## Commands

Without Make, run the Docker commands listed for each target in the [Makefile](../Makefile).

| Command | Purpose |
| --- | --- |
| `make dev` | Start the development environment |
| `make stop` | Stop the application and the development environment |
| `make build` | Build frontend and runtime images |
| `make test` | Run automated tests, with a disposable Redis for the Python tests |
| `make lint` | Check lint rules |
| `make format` | Apply formatting |
| `make typecheck` | Check static types and generated API types |
| `make types` | Regenerate the OpenAPI document and TypeScript types after an API change |
| `make -j3 e2e` | Run the [browser tests](testing.md#browser-tests) in three browsers |
| `make check` | Run format check, lint, typecheck, tests and builds |
| `make clean` | Remove containers and images built here. Preserves the data volumes. |

`make -j4 check` runs independent checks in parallel.

The web workspace uses pnpm, strict TypeScript, ESLint, Prettier and Vitest. The Python workspace uses uv, Ruff, mypy and pytest. TypeScript stays on 5.9 until typescript-eslint and openapi-typescript support a newer major version. Follow the [testing strategy](testing.md).

To change dependencies, edit the manifest and refresh the lockfile in a container:

```sh
docker run --rm -v "$PWD:/app" -w /app ghcr.io/astral-sh/uv:0.9.30-python3.13-bookworm-slim uv lock
docker run --rm -v "$PWD:/app" -w /app node:24-alpine sh -c "npm install -g pnpm@12.31.0 && pnpm install --lockfile-only"
```
