// Applies any migration files in drizzle/ that the database hasn't run yet.
// Used in production (the Docker image), where the drizzle-kit dev tool isn't installed.
// Safe to run on every start: already-applied migrations are skipped.
import { migrate } from "drizzle-orm/node-postgres/migrator";
import { db, pool } from "../db/client.js";

await migrate(db, { migrationsFolder: "drizzle" });
console.log("Migrations are up to date");
await pool.end();
