FROM node:24.11.0-bookworm-slim
RUN apt-get update && apt-get install -y --no-install-recommends \
    ca-certificates libnss3-tools xvfb xauth \
    && rm -rf /var/lib/apt/lists/*
RUN npm install --global pnpm@11.21.0
WORKDIR /work/e2e
COPY e2e/package.json e2e/pnpm-lock.yaml ./
RUN pnpm install --frozen-lockfile && pnpm exec playwright install --with-deps chrome
COPY e2e/verify-pwa.mjs ./
COPY infra/verify-pwa.sh /usr/local/bin/verify-pwa
ENTRYPOINT ["sh", "/usr/local/bin/verify-pwa"]
