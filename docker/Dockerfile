FROM node:24-alpine AS web-tools
RUN npm install --global pnpm@12.31.0
WORKDIR /app
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY apps/web/package.json apps/web/
COPY apps/e2e/package.json apps/e2e/
COPY packages/game-engine/package.json packages/game-engine/
COPY packages/shared/package.json packages/shared/
RUN pnpm install --frozen-lockfile
COPY . .

FROM web-tools AS web-build
RUN pnpm build

# Keep the version equal to apps/e2e/package.json.
FROM mcr.microsoft.com/playwright:v1.65.0-noble AS browser-tests
# Firefox runs no audio graph without an output. PulseAudio offers a silent one.
RUN apt-get update && apt-get install -y --no-install-recommends pulseaudio && rm -rf /var/lib/apt/lists/*
COPY --from=web-tools /app /app
WORKDIR /app/apps/e2e
ENTRYPOINT ["sh", "-c", "pulseaudio --start --exit-idle-time=-1 2>/dev/null; exec \"$@\"", "--"]

FROM ghcr.io/astral-sh/uv:0.9.30-python3.13-bookworm-slim AS python-base
ENV UV_LINK_MODE=copy UV_PROJECT_ENVIRONMENT=/venv UV_PYTHON_DOWNLOADS=never \
    PATH=/venv/bin:$PATH PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1
WORKDIR /app
COPY pyproject.toml uv.lock ./
COPY apps/api/pyproject.toml apps/api/
COPY apps/worker/pyproject.toml apps/worker/

FROM python-base AS python-tools
RUN apt-get update && apt-get install -y --no-install-recommends ffmpeg && rm -rf /var/lib/apt/lists/*
RUN uv sync --frozen --no-install-workspace
COPY . .
RUN uv sync --frozen

FROM python-base AS app-build
RUN uv sync --frozen --no-dev --no-install-workspace --package slopstar-api
COPY apps/api apps/api
RUN uv sync --frozen --no-dev --no-editable --package slopstar-api

FROM python-base AS worker-build
RUN uv sync --frozen --no-dev --no-install-workspace --package slopstar-worker --extra models
COPY apps/api apps/api
COPY apps/worker apps/worker
RUN uv sync --frozen --no-dev --no-editable --package slopstar-worker --extra models

FROM python:3.13-slim-bookworm AS runtime
ENV PATH=/venv/bin:$PATH PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1
RUN useradd --uid 10001 --no-create-home slopstar && install -d -o slopstar -g slopstar /data

FROM runtime AS worker
RUN apt-get update && apt-get install -y --no-install-recommends ffmpeg libgomp1 && rm -rf /var/lib/apt/lists/*
# yt-dlp runs YouTube's player scripts in this sandboxed JavaScript runtime.
COPY --from=denoland/deno:bin@sha256:dcadea25f8b10026c9242f00d966e51563ef3adaee5d25cc9d2ae416835980c6 /deno /usr/local/bin/deno
COPY --from=worker-build /venv /venv
# Model weights are downloaded once into the data volume. The threshold returns freed
# memory at once, which halves the need of the lyrics model after loading.
ENV HOME=/tmp HF_HOME=/data/cache/models HF_HUB_DISABLE_TELEMETRY=1 TORCH_HOME=/data/cache/models MALLOC_MMAP_THRESHOLD_=1048576
USER slopstar
CMD ["python", "-m", "slopstar_worker.main"]

FROM runtime AS app
ENV SLOPSTAR_WEB_DIR=/srv/web
COPY --from=app-build /venv /venv
COPY --from=web-build /app/apps/web/dist /srv/web
USER slopstar
CMD ["uvicorn", "--factory", "slopstar_api.main:create_configured_app", "--host", "0.0.0.0", "--port", "8000", "--timeout-graceful-shutdown", "2"]
