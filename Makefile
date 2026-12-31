BUILD = docker build --quiet --file docker/Dockerfile
WEB = docker run --rm slopstar-web-tools
PYTHON = docker run --rm slopstar-python-tools
TEST = docker compose --file compose.test.yaml
DEV = docker compose --file compose.yaml --file compose.dev.yaml

.PHONY: dev stop build test lint format format-check typecheck types check clean web-tools python-tools e2e e2e-images

dev:
	$(DEV) up --build

stop:
	$(DEV) down
	docker compose down

build:
	docker compose build

web-tools:
	@$(BUILD) --target web-tools --tag slopstar-web-tools . >/dev/null

python-tools:
	@$(BUILD) --target python-tools --tag slopstar-python-tools . >/dev/null

test: web-tools python-tools
	$(WEB) pnpm test
	$(TEST) run --rm tests; status=$$?; $(TEST) down; exit $$status

# Each browser gets its own application, so they can run side by side: make -j3 e2e
E2E = BROWSER=$* docker compose --project-name slopstar-e2e-$* --file compose.e2e.yaml

e2e: e2e-chromium e2e-firefox e2e-webkit

e2e-images: web-tools python-tools
	@$(BUILD) --target browser-tests --tag slopstar-browser-tests . >/dev/null
	@docker compose build --quiet app

e2e-%: e2e-images
	@mkdir -p test-results/$*
	$(E2E) run --rm browser && \
		! $(E2E) run --rm --no-deps seed grep --recursive --text --quiet "Secret Singer" /data && \
		! $(E2E) logs app | grep "Secret Singer"; \
		status=$$?; $(E2E) down --volumes; exit $$status

lint: web-tools python-tools
	$(WEB) pnpm lint
	$(PYTHON) sh -c "ruff check . && lint-imports --no-cache"

format: web-tools python-tools
	docker run --rm --volume "$(CURDIR):/src" --workdir /src slopstar-web-tools /app/node_modules/.bin/prettier --write .
	docker run --rm --volume "$(CURDIR):/src" --workdir /src slopstar-python-tools ruff format --no-cache .

format-check: web-tools python-tools
	$(WEB) pnpm format:check
	$(PYTHON) ruff format --check .

typecheck: web-tools python-tools
	$(WEB) pnpm typecheck
	$(PYTHON) mypy

types: python-tools
	$(PYTHON) python -m slopstar_api.openapi > packages/shared/openapi.json
	@$(MAKE) web-tools
	docker run --rm --volume "$(CURDIR)/packages/shared:/out" slopstar-web-tools \
		sh -c "pnpm generate && cp packages/shared/src/api.ts /out/src/api.ts"

check: format-check lint typecheck test build

clean:
	$(DEV) down --rmi local --remove-orphans
	docker compose down --rmi local --remove-orphans
	docker image rm --force slopstar-web-tools slopstar-python-tools
