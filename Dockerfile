# ── Stage 1: build ───────────────────────────────────────────────────────────
# Has all dev tools (TypeScript etc.). Only its output (dist/) is kept.
FROM node:24-slim AS build
WORKDIR /app

# Copy the dependency list first: Docker caches this step, so changing your code
# doesn't re-download every package.
COPY package.json package-lock.json ./
RUN npm ci

COPY tsconfig.json tsconfig.build.json ./
COPY src ./src
RUN npm run build

# ── Stage 2: run ─────────────────────────────────────────────────────────────
# Small final image: production packages + compiled JavaScript + migration files only.
FROM node:24-slim AS runtime
ENV NODE_ENV=production
WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci --omit=dev && npm cache clean --force

COPY --from=build /app/dist ./dist
COPY drizzle ./drizzle

# Don't run as root: if the app were ever hacked, the attacker gets a powerless user.
USER node
EXPOSE 3000

# On start: bring the database schema up to date, make sure the SYSTEM account exists,
# then start the server. (Fine for one server; with many, run migrations as a separate step.)
CMD ["sh", "-c", "node dist/scripts/migrate.js && node dist/scripts/seed.js && node dist/server.js"]
