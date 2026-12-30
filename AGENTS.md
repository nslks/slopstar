# Working on SlopStar

1. Read README.md, GLOSSARY.md, docs/product-spec.md and docs/adr/README.md. Follow the relevant accepted ADRs. Read the issue, parent and blockers on GitHub. Confirm the expected result and exclusions.
2. Keep the product baseline intact. A backlog item describes a goal. It does not resolve an open architecture question. Raise conflicts with the owner and record durable decisions in docs/adr/. Never infer permission to obtain media from a URL.
3. Follow CONTRIBUTING.md. Work on one short-lived branch. Keep code, issues and docs in English. Use Docker for project tooling. Do not install host dependencies, read secrets or commit local configuration.
4. Match changes to each acceptance criterion. Test failure and recovery paths, document the commands, results and any gaps. Use only authorized fixtures. Never retain player audio or game results.
5. Update affected docs. Open a PR linking the issue with “Closes #N”. Track progress on GitHub. Do not tag, publish or deploy without an explicit request.

No particular assistant, provider, editor or conversation history is required.

## Implementation workflow

Read [architecture](docs/architecture.md) and follow [the definition of done](CONTRIBUTING.md#definition-of-done). Satisfy all criteria within scope, include tests and documentation, enforce dependency rules and leave no partial placeholders or new lint or type errors. Require passing CI checks. Use [make check](docs/development.md) after foundation tooling exists. Never report planned checks as passing.
