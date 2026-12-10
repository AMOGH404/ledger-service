// Small shortcuts so each test reads like a story: "register Asha, fund her, send money".
import { eq, sql } from "drizzle-orm";
import type { Server } from "node:http";
import request from "supertest";
import { createApp } from "../src/app.js";
import { db } from "../src/db/client.js";
import { accounts, users } from "../src/db/schema.js";

// One real HTTP server per test file, on a random free port (0 = "pick any").
export function startServer(): Server {
  return createApp().listen(0);
}

// Wipe every table and put back the one row the app needs: the SYSTEM account.
export async function resetDb() {
  await db.execute(
    sql`TRUNCATE ledger_entries, transactions, accounts, users RESTART IDENTITY CASCADE`,
  );
  await db.insert(accounts).values({ type: "SYSTEM", currency: "INR" });
}

const PASSWORD = "password123";

// Register + log in. Returns the token to use as "Authorization: Bearer <token>".
export async function signUp(server: Server, email: string, role: "USER" | "ADMIN" = "USER") {
  await request(server).post("/auth/register").send({ email, password: PASSWORD }).expect(201);
  if (role === "ADMIN") {
    await db.update(users).set({ role: "ADMIN" }).where(eq(users.email, email));
  }
  const res = await request(server)
    .post("/auth/login")
    .send({ email, password: PASSWORD })
    .expect(200);
  return res.body.token as string;
}

export async function openAccount(server: Server, token: string): Promise<string> {
  const res = await request(server)
    .post("/accounts")
    .set("Authorization", `Bearer ${token}`)
    .send({})
    .expect(201);
  return res.body.account.id as string;
}

export async function deposit(
  server: Server,
  adminToken: string,
  accountId: string,
  amount: number,
) {
  await request(server)
    .post("/admin/deposits")
    .set("Authorization", `Bearer ${adminToken}`)
    .send({ accountId, amount, idempotencyKey: `deposit-${crypto.randomUUID()}` })
    .expect(201);
}

export async function balanceOf(server: Server, token: string, accountId: string) {
  const res = await request(server)
    .get(`/accounts/${accountId}`)
    .set("Authorization", `Bearer ${token}`)
    .expect(200);
  return res.body.account.balance as number;
}

// The two rules that must ALWAYS hold in a double-entry ledger, whatever happened:
//   1. all entries together add up to 0 (money is never created or destroyed)
//   2. every transaction has exactly 2 entries that add up to 0
export async function ledgerProblems() {
  const total = await db.execute<{ sum: string }>(
    sql`SELECT COALESCE(SUM(amount), 0) AS sum FROM ledger_entries`,
  );
  const broken = await db.execute<{ count: string }>(sql`
    SELECT count(*) AS count FROM (
      SELECT transaction_id FROM ledger_entries
      GROUP BY transaction_id
      HAVING SUM(amount) <> 0 OR count(*) <> 2
    ) x`);
  return { total: Number(total.rows[0]!.sum), brokenTransactions: Number(broken.rows[0]!.count) };
}
