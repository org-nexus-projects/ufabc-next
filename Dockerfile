ARG NODE_VERSION="24.12.0"

FROM node:${NODE_VERSION}-alpine AS runtime

ENV NODE_OPTIONS="--enable-source-maps --max-old-space-size=2048"

# Necessary for turborepo
RUN apk update && apk add --no-cache libc6-compat
WORKDIR /workspace
# enable corepack for pnpm
RUN npm i -g pnpm@10.33.2 tsx

FROM runtime as fetcher
COPY pnpm*.yaml ./

# mount pnpm store as cache & fetch dependencies
RUN --mount=type=cache,id=pnpm-store,target=/root/.local/share/pnpm-store \
  pnpm fetch --ignore-scripts

FROM fetcher as builder
# specify the app in apps/ we want to build
ARG APP_NAME=@next/core
ENV APP_NAME=${APP_NAME}


WORKDIR /workspace
COPY . .

RUN pnpm i

# build app

RUN --mount=type=cache,target=/workspace/node_modules/.cache \
  pnpm turbo run build --filter="${APP_NAME}"

# deploy app
FROM builder as deployer
WORKDIR /workspace
RUN export NODE_ENV=prod
RUN pnpm --config.inject-workspace-packages=true --filter "${APP_NAME}" deploy --prod --ignore-scripts ./out

FROM runtime AS dev
WORKDIR /workspace

COPY pnpm-lock.yaml pnpm-workspace.yaml package.json ./

COPY apps/core/package.json apps/core/package.json
COPY apps/core/tsconfig.json apps/core/tsconfig.json
COPY apps/web/package.json apps/web/package.json
COPY apps/extension/package.json apps/extension/package.json
COPY packages/connectors/package.json packages/connectors/package.json
COPY packages/db/package.json packages/db/package.json
COPY packages/logger/package.json packages/logger/package.json
COPY packages/queues/package.json packages/queues/package.json
COPY packages/services/package.json packages/services/package.json
COPY packages/testing/package.json packages/testing/package.json
COPY packages/utils/package.json packages/utils/package.json
COPY tools/docker-infra/package.json tools/docker-infra/package.json
COPY tools/tsconfig/package.json tools/tsconfig/package.json

RUN pnpm install --frozen-lockfile --ignore-scripts

CMD ["pnpm", "--filter", "@next/core", "run", "dev:local"]

FROM runtime as runner
WORKDIR /workspace

RUN apk update && apk upgrade

# Don't run production as root
RUN addgroup --system --gid 1001 backend
RUN adduser --system --uid 1001 core
USER root

#  copy files needed to run the app

COPY --chown=core:backend --from=deployer /workspace/out/package.json .
COPY --chown=core:backend --from=deployer /workspace/out/node_modules/ ./node_modules
COPY --chown=core:backend --from=deployer /workspace/out/dist/ ./dist

EXPOSE 5000

# start the app; the deploy mounts .env
CMD ["tsx", "--env-file=/workspace/.env", "dist/server.js"]
