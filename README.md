# ledger-service

A double-entry ledger service with safe, idempotent money transfers.

![CI](https://github.com/AMOGH404/ledger-service/actions/workflows/ci.yml/badge.svg)

## Run locally

```bash
cp .env.example .env     # then set your own JWT_SECRET
docker compose up -d     # PostgreSQL
npm install
npm run db:migrate       # create the tables
npm run db:seed          # create the SYSTEM account (where deposits come from)
npm run dev
```

- API: http://localhost:3000/health → `{"ok":true,"db":"up"}`
- **Interactive docs:** http://localhost:3000/docs
- Make a user an admin: `npm run make-admin -- you@example.com` (then log in again)

## Run with Docker

```bash
docker build -t ledger-service .
docker run -p 3000:3000 \
  -e DATABASE_URL=postgres://user:pass@host:5432/db \
  -e JWT_SECRET=a-long-random-secret-of-32-chars-or-more \
  ledger-service
```

The container applies migrations and seeds the SYSTEM account on start.

## Scripts

| Script                            | What it does                                   |
| --------------------------------- | ---------------------------------------------- |
| `npm run dev`                     | Start with hot reload                          |
| `npm run build` / `npm start`     | Compile to `dist/` and run it                  |
| `npm test`                        | Run all tests (needs PostgreSQL running)       |
| `npm run test:watch`              | Re-run tests on every save                     |
| `npm run typecheck`               | TypeScript check (app + tests)                 |
| `npm run lint`                    | ESLint                                         |
| `npm run format` / `format:check` | Prettier (fix / check only)                    |
| `npm run db:generate`             | Create a migration from changes in `schema.ts` |
| `npm run db:migrate`              | Apply migrations                               |
| `npm run db:seed`                 | Create the SYSTEM account                      |
| `npm run db:studio`               | Browse the database in your browser            |
| `npm run make-admin -- <email>`   | Promote a user to ADMIN                        |

## Tests

`npm test` runs 42 integration tests against a separate `ledger_test` database (created
automatically). They include concurrency tests: e.g. 30 requests trying to spend the same
₹100 at once, repeated 10 times, must produce exactly one winner each time. Removing the
row lock makes that test fail.

GitHub Actions runs format, lint, typecheck, build, tests and a Docker build on every push.
