# Dependency rules

Use the same boundaries in TypeScript and Python. A small context may stay in a few files. Create layers only where they carry behavior.

- Domain code depends on values, rules and explicit domain contracts. No React, browser devices, HTTP, SQLAlchemy, Redis, FastAPI or model imports.
- Application code coordinates use cases through ports. Implementations belong to infrastructure. Wire them at application startup.
- Presentation maps requests and UI actions into use cases. Keep Pydantic transport models and generated API types at the boundary.
- Import another context through its published interface. Never reach into another context’s tables, private modules or component state. Avoid cycles and business logic in shared helpers.

Use dependency-cruiser for TypeScript and Import Linter for Python. Include failing examples for domain-to-framework and cross-context private imports in isolated rule tests. Check a permitted adapter-to-port dependency too. A new exception requires an explicit design review.
