# Two images from one file: "api" (also the worker, live updates and migrations) and "web".
FROM oven/bun:1.4.5-alpine AS base
WORKDIR /app
COPY package.json bun.lock ./
COPY apps/api/package.json apps/api/
COPY apps/web/package.json apps/web/

FROM base AS build
RUN bun install --frozen-lockfile
COPY apps apps
# The website imports types from the API, so it needs both.
ENV API_URL=http://api:4000 LIVE_URL=http://live:4001 NEXT_TELEMETRY_DISABLED=1
RUN bun run --filter web build

FROM base AS api
ENV NODE_ENV=production HOST=0.0.0.0
# Without "peer" it would bring in Next.js, which Better Auth can also work with.
RUN bun install --frozen-lockfile --production --omit peer --filter api
COPY apps/api apps/api
WORKDIR /app/apps/api
USER bun
CMD ["bun", "src/index.ts"]

FROM oven/bun:1.4.5-alpine AS web
ENV NODE_ENV=production HOSTNAME=0.0.0.0 PORT=3000 API_URL=http://api:4000 LIVE_URL=http://live:4001 NEXT_TELEMETRY_DISABLED=1
WORKDIR /app
COPY --from=build --chown=bun:bun /app/apps/web/.next/standalone ./
COPY --from=build --chown=bun:bun /app/apps/web/.next/static apps/web/.next/static
USER bun
CMD ["bun", "apps/web/server.js"]
