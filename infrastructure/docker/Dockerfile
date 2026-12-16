# Tactveil: single service (API, dashboard, docs, playground). Build from the repo root:
#   docker build -f infrastructure/docker/Dockerfile -t tactveil .
FROM node:26-slim AS build
WORKDIR /repo
RUN corepack enable
COPY pnpm-workspace.yaml pnpm-lock.yaml package.json ./
COPY apps/web/package.json apps/web/
COPY packages/server/package.json packages/server/
COPY packages/sdk/package.json packages/sdk/
COPY packages/solana/package.json packages/solana/
COPY examples/vanilla-js/package.json examples/vanilla-js/
RUN pnpm install --frozen-lockfile
COPY . .
RUN pnpm --filter @tactveil/sdk build && pnpm --filter @tactveil/web build

FROM node:26-slim
WORKDIR /repo
ENV NODE_ENV=production
RUN corepack enable && useradd --system --uid 10001 tactveil
COPY --from=build --chown=tactveil /repo /repo
USER tactveil
EXPOSE 3000
WORKDIR /repo/apps/web
CMD ["pnpm", "start"]
