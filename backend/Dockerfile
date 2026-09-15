# Production-образ backend. Сборка: docker build -t sostav-backend backend/
FROM python:3.12-slim AS base

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    UV_COMPILE_BYTECODE=1 \
    UV_LINK_MODE=copy

COPY --from=ghcr.io/astral-sh/uv:0.12 /uv /usr/local/bin/uv

WORKDIR /app

# Сначала зависимости — слой кэшируется, пока не меняется uv.lock.
COPY pyproject.toml uv.lock ./
RUN uv sync --frozen --no-dev --no-install-project

COPY . .
RUN uv sync --frozen --no-dev

RUN useradd --system --uid 10001 sostav && mkdir -p /app/media && chown sostav /app/media
USER sostav

EXPOSE 8000

# Миграции применяются отдельной командой при деплое: docker run ... uv run alembic upgrade head
# --proxy-headers нужен за reverse proxy, чтобы лимиты считались по реальному IP клиента.
CMD ["uv", "run", "--no-sync", "uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8000", \
     "--proxy-headers", "--forwarded-allow-ips", "*", "--workers", "2"]
