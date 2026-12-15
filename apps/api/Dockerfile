# Build context: repository root (see compose.yaml).
# Defaults to offline mock backend; no model weights are downloaded or baked in.
# Base image digest pinning should be applied on a Docker-enabled host during release builds.
FROM python:3.11-slim-bookworm

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PIP_DISABLE_PIP_VERSION_CHECK=1 \
    MEDVISION_API_HOST=0.0.0.0 \
    MEDVISION_API_PORT=8000 \
    MEDVISION_INFERENCE_BACKEND=mock \
    MEDVISION_REPORT_DIR=/app/data/reports \
    MEDVISION_LOCAL_STORAGE_ONLY=true \
    MEDVISION_AUTO_CLEANUP_REPORTS=false

# Install licensed Unicode fonts for Arabic/mixed-script PDF export (fpdf2 + HarfBuzz).
# Exact Debian font file paths should be verified during the first Linux container build.
RUN apt-get update \
    && apt-get install -y --no-install-recommends \
        ca-certificates \
        fonts-dejavu-core \
        fonts-noto-core \
    && rm -rf /var/lib/apt/lists/*

WORKDIR /app

# Copy packaging metadata and locked constraints first for layer caching.
COPY apps/api/pyproject.toml apps/api/requirements.lock /app/apps/api/
COPY apps/api/src /app/apps/api/src

# Install runtime dependencies constrained by requirements.lock (Linux resolves uvloop via -c).
RUN python -m pip install --no-cache-dir -c /app/apps/api/requirements.lock /app/apps/api \
    && groupadd --system --gid 10001 medvision \
    && useradd --system --uid 10001 --gid medvision --home-dir /app --shell /usr/sbin/nologin medvision \
    && mkdir -p /app/data/reports \
    && chown -R medvision:medvision /app/data

USER medvision

EXPOSE 8000

# Note: /api/v1/health reports HTTP 200 liveness even when an external backend is not ready.
HEALTHCHECK --interval=30s --timeout=5s --start-period=15s --retries=3 \
    CMD python -c "import urllib.request; urllib.request.urlopen('http://127.0.0.1:8000/api/v1/health', timeout=3).read()" || exit 1

# Keep --workers 1 while inference/storage locks remain process-local.
CMD ["uvicorn", "medvision.api.app:create_app", "--factory", "--host", "0.0.0.0", "--port", "8000", "--workers", "1"]
