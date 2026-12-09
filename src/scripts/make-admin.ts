// Promotes an existing user to ADMIN. Admins are never created through the API.
//   npm run make-admin -- someone@example.com
import { eq } from "drizzle-orm";
import { db, pool } from "../db/client.js";
import { users } from "../db/schema.js";

const email = process.argv[2]?.trim().toLowerCase();
if (!email) {
  console.error("Usage: npm run make-admin -- <email>");
  process.exit(1);
}

const updated = await db
  .update(users)
  .set({ role: "ADMIN" })
  .where(eq(users.email, email))
  .returning({ email: users.email });

console.log(
  updated.length
    ? `${email} is now an ADMIN. Log in again to get a new token.`
    : `No user with email ${email}`,
);
await pool.end();
process.exit(updated.length ? 0 : 1);
