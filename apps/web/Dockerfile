# Build context: repository root (see compose.yaml).
# Stage 1: build the unchanged React + TypeScript + Vite bundle.
# Base image digest pinning should be applied on a Docker-enabled host during release builds.
FROM node:24-alpine AS builder

WORKDIR /app/apps/web

COPY apps/web/package.json apps/web/package-lock.json ./
RUN npm ci --no-audit --no-fund

COPY apps/web/index.html apps/web/postcss.config.js apps/web/tailwind.config.ts apps/web/tsconfig.json apps/web/vite.config.ts ./
COPY apps/web/public ./public
COPY apps/web/src ./src

RUN npm run build

# Stage 2: serve static assets and proxy /api/ with non-root nginx on port 8080.
FROM nginxinc/nginx-unprivileged:1.27-alpine

COPY apps/web/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=builder /app/apps/web/dist /usr/share/nginx/html

EXPOSE 8080

HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
    CMD wget -q -O /dev/null http://127.0.0.1:8080/healthz || exit 1
