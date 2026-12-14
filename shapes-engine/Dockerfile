FROM python:3.12-slim AS base

WORKDIR /app

ENV PYTHONUNBUFFERED=1 \
    PYTHONDONTWRITEBYTECODE=1 \
    YOLO_CONFIG_DIR=/tmp/Ultralytics

# download extra dependencies for opencv that ultralytics uses
RUN apt-get update && apt-get install -y --no-install-recommends \
libgl1 \
libglib2.0-0 \
libxcb1 \
libx11-xcb1 \
&& rm -rf /var/lib/apt/lists/*

COPY --from=ghcr.io/astral-sh/uv:latest /uv /bin/uv
COPY requirements.txt ./

# download lighter version of torch for cpu (quicker builds)
RUN --mount=type=cache,target=/root/.cache/uv \
    uv pip install --system \
    --extra-index-url https://download.pytorch.org/whl/cpu \
    --index-strategy unsafe-best-match \
    -r requirements.txt

RUN useradd --create-home --uid 10001 app

FROM base AS development
COPY . .
EXPOSE 8000
CMD ["uvicorn", "main:app", "--app-dir", "src", "--host", "0.0.0.0", "--port", "8000", "--reload"]

FROM base AS production
COPY --chown=app:app . .
USER app
RUN test -r weights/best.pt
EXPOSE 8000
CMD ["uvicorn", "main:app", "--app-dir", "src", "--host", "0.0.0.0", "--port", "8000"]

FROM base AS test
ENV INTERNAL_API_KEY=test-api-key \
    PYTHONPATH=/app/src
COPY --chown=app:app . .
USER app
RUN test -r weights/best.pt
CMD ["pytest", "-v"]