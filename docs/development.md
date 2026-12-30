# Development

Start with the [first epic](https://github.com/nslks/slopstar/issues/1). Read the child issue and its blockers before starting. The architecture baseline is accepted. The development container remains to be built. There is no application build or automated test command yet.

For documentation changes, check local Markdown links, verify references against accepted ADRs and run `git diff --check` before staging or `git diff --cached --check` after staging. For research, state permissions, fixture provenance, reproduction steps, environment, measurements and limitations. Keep raw media and private details out of Git.

## Planned commands

These targets are the acceptance contract for [foundation work](https://github.com/nslks/slopstar/issues/19). They are unavailable until implemented. Make delegates to Docker Compose. Document the equivalent Compose commands for hosts without Make. No host package installation is required.

| Command | Purpose |
| --- | --- |
| `make dev` | Start the development environment |
| `make build` | Build frontend and runtime images |
| `make test` | Run automated tests |
| `make lint` | Check lint rules |
| `make format` | Apply formatting |
| `make typecheck` | Check static types and generated API compatibility |
| `make check` | Run all mandatory PR checks including non-writing format checks |
| `make clean` | Remove disposable build outputs only. Preserve local data and volumes. |

Use pnpm, strict TypeScript, ESLint and Prettier for the web workspace. Use uv, Ruff and mypy for Python. Run all project tooling in containers. Follow the [testing strategy](testing.md).
