// Tests use their OWN database ("ledger_test"), separate from your dev data in "ledger".
// Every test wipes it, so it must never point at a real database.
// In CI this comes from the TEST_DATABASE_URL environment variable.
export const TEST_DATABASE_URL =
  process.env.TEST_DATABASE_URL ?? "postgres://ledger:ledger@localhost:5432/ledger_test";
