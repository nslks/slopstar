# Dependency rules

Use the same boundaries in TypeScript and Python. A small context may stay in a few files. Create layers only where they carry behavior.

- Domain code depends on values, rules and explicit domain contracts. No React, browser devices, HTTP, SQLAlchemy, Redis, FastAPI or model imports.
- Application code coordinates use cases through ports. Implementations belong to infrastructure. Wire them at application startup.
- Presentation maps requests and UI actions into use cases. Keep Pydantic transport models and generated API types at the boundary.
- Import another context through its published interface. Never reach into another context’s tables, private modules or component state. Avoid cycles and business logic in shared helpers.

## Layout

| Workspace | Convention |
| --- | --- |
| Python context | A package in `slopstar_api`. `__init__.py` is its published interface. Names with a leading underscore are private and hold its rules and use cases, starting with `_domain.py`. They import no frameworks. |
| Python adapters | `http.py`, `storage.py` and similar modules in the context. Only the startup modules `slopstar_api.main`, `slopstar_api.phone_server`, `slopstar_worker.main`, `slopstar_worker.jobs` and `slopstar_worker.stages` import them. |
| Web context | A folder in `apps/web/src/domains`. `index.ts` is its published interface. `domain/` holds its rules. Hooks named `use…` coordinate use cases, other `.ts` files are adapters to the browser and the API. |
| Game engine | `packages/game-engine/src` imports nothing outside itself. |

## Enforcement

`make lint` runs Import Linter with the contracts in [pyproject.toml](../../pyproject.toml) and dependency-cruiser with [its rules](../../.dependency-cruiser.js). `make test` adds deliberate violations to isolated copies and expects each rule to reject them. A test fails if a module of a Python context is neither private nor an adapter nor listed as published. ESLint forbids browser globals such as `fetch` and `document` in domain folders and in the engine, because imports do not reveal them. Add each new Python framework or model library to the forbidden list for domain code.

Use dependency-cruiser for TypeScript and Import Linter for Python. Include failing examples for domain-to-framework and cross-context private imports in isolated rule tests. Check a permitted adapter-to-port dependency too. A new exception requires an explicit design review.
