# Contributing

Choose an unblocked child issue. Check its acceptance criteria with the linked specification and decisions. For design work, include alternatives and the impact on existing behavior. Request an owner decision when the requirements conflict.

Branch from current main using a short name such as docs/17-media-review. Keep each PR focused. Write a descriptive English commit message. Include evidence for each acceptance criterion, documentation changes and unresolved risks. Use a squash merge through a PR to main. Main builds must never deploy.

Report security problems privately to the maintainer. Keep credentials, personal recordings and third-party media out of issues and fixtures.

## Definition of done

Meet every acceptance criterion within issue scope. Include relevant tests in the same PR, update affected documentation and follow the [dependency rules](docs/architecture/dependency-rules.md). Leave no unfinished placeholders in the delivered behavior. Do not introduce lint or type errors. All required CI checks must pass before merge. Document missing evidence honestly and keep incomplete issues open. See [testing](docs/testing.md).
