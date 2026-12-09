// Creates the data the app needs before it can work: one SYSTEM account per currency.
// Deposits take money FROM this account. Safe to run many times.
//   npm run db:seed
import { db, pool } from "../db/client.js";
import { accounts } from "../db/schema.js";

const created = await db
  .insert(accounts)
  .values({ type: "SYSTEM", currency: "INR" })
  // Already exists? Do nothing (the unique index allows only one SYSTEM account per currency).
  .onConflictDoNothing()
  .returning({ id: accounts.id });

console.log(created.length ? "Created SYSTEM account for INR" : "SYSTEM account already exists");
await pool.end(); // close DB connections so the script can exit
