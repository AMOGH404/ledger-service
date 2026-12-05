# ledger-service

A double-entry ledger service with safe, idempotent money transfers.

## Run locally

```bash
cp .env.example .env
docker compose up -d   # PostgreSQL (needed from Phase 2 on)
npm install
npm run dev
curl http://localhost:3000/health   # {"ok":true}
```

## Scripts

| Script                        | What it does          |
| ----------------------------- | --------------------- |
| `npm run dev`                 | Start with hot reload |
| `npm run build` / `npm start` | Compile and run       |
| `npm run typecheck`           | TypeScript check      |
| `npm run lint`                | ESLint                |
| `npm run format`              | Prettier              |
