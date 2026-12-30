FROM node:24-alpine AS web-tools
RUN npm install --global pnpm@12.31.0
WORKDIR /app
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY apps/web/package.json apps/web/
COPY packages/shared/package.json packages/shared/
RUN pnpm install --frozen-lockfile
COPY . .

FROM web-tools AS web-build
RUN pnpm build

FROM ghcr.io/astral-sh/uv:0.9.30-python3.13-bookworm-slim AS python-base
ENV UV_LINK_MODE=copy UV_PROJECT_ENVIRONMENT=/venv UV_PYTHON_DOWNLOADS=never \
    PATH=/venv/bin:$PATH PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1
WORKDIR /app
COPY pyproject.toml uv.lock ./
COPY apps/api/pyproject.toml apps/api/
COPY apps/worker/pyproject.toml apps/worker/

FROM python-base AS python-tools
RUN uv sync --frozen --no-install-workspace
COPY . .
RUN uv sync --frozen

FROM python-base AS runtime-build
RUN uv sync --frozen --no-dev --no-install-workspace
COPY apps/api apps/api
COPY apps/worker apps/worker
RUN uv sync --frozen --no-dev --no-editable

FROM python:3.13-slim-bookworm AS runtime
ENV PATH=/venv/bin:$PATH PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1
RUN useradd --uid 10001 --no-create-home slopstar && install -d -o slopstar -g slopstar /data
COPY --from=runtime-build /venv /venv
USER slopstar

FROM runtime AS worker
CMD ["python", "-m", "slopstar_worker.main"]

FROM runtime AS app
ENV SLOPSTAR_WEB_DIR=/srv/web
COPY --from=web-build /app/apps/web/dist /srv/web
CMD ["uvicorn", "--factory", "slopstar_api.main:create_configured_app", "--host", "0.0.0.0", "--port", "8000"]
