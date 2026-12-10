import type { Server } from "node:http";
import request from "supertest";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { pool } from "../src/db/client.js";
import {
  balanceOf,
  deposit,
  ledgerProblems,
  openAccount,
  resetDb,
  signUp,
  startServer,
} from "./helpers.js";

let server: Server;
let admin: string;
let asha: string;
let ravi: string;
let ashaAccount: string;
let raviAccount: string;

beforeAll(() => {
  server = startServer();
});
beforeEach(async () => {
  await resetDb();
  admin = await signUp(server, "admin@example.com", "ADMIN");
  asha = await signUp(server, "asha@example.com");
  ravi = await signUp(server, "ravi@example.com");
  ashaAccount = await openAccount(server, asha);
  raviAccount = await openAccount(server, ravi);
  await deposit(server, admin, ashaAccount, 100_000); // Asha starts with ₹1000
});
// After EVERY test, whatever it did, the books must still balance.
afterEach(async () => {
  expect(await ledgerProblems()).toEqual({ total: 0, brokenTransactions: 0 });
});
afterAll(async () => {
  server.close();
  await pool.end();
});

function send(token: string, body: Record<string, unknown>) {
  return request(server)
    .post("/transfers")
    .set("Authorization", `Bearer ${token}`)
    .send({ idempotencyKey: `transfer-${crypto.randomUUID()}`, ...body });
}

describe("POST /transfers", () => {
  it("moves money from sender to receiver", async () => {
    const res = await send(asha, {
      fromAccountId: ashaAccount,
      toAccountId: raviAccount,
      amount: 20_000,
    }).expect(201);
    expect(res.body.replayed).toBe(false);
    expect(await balanceOf(server, asha, ashaAccount)).toBe(80_000);
    expect(await balanceOf(server, ravi, raviAccount)).toBe(20_000);
  });

  it("refuses to spend from someone else's account (404)", async () => {
    // Ravi tries to pull money OUT of Asha's account. The tutorial allowed this.
    await send(ravi, { fromAccountId: ashaAccount, toAccountId: raviAccount, amount: 100 }).expect(
      404,
    );
    expect(await balanceOf(server, asha, ashaAccount)).toBe(100_000);
  });

  it("refuses to spend more than the balance (409)", async () => {
    const res = await send(asha, {
      fromAccountId: ashaAccount,
      toAccountId: raviAccount,
      amount: 100_001,
    }).expect(409);
    expect(res.body.error.code).toBe("INSUFFICIENT_FUNDS");
  });

  it.each([-100, 0, 10.5])("rejects amount %s (400)", async (amount) => {
    await send(asha, { fromAccountId: ashaAccount, toAccountId: raviAccount, amount }).expect(400);
  });

  it("rejects sending to the same account (400)", async () => {
    await send(asha, { fromAccountId: ashaAccount, toAccountId: ashaAccount, amount: 100 }).expect(
      400,
    );
  });

  it("rejects an unknown receiving account (404)", async () => {
    await send(asha, {
      fromAccountId: ashaAccount,
      toAccountId: "00000000-0000-4000-8000-000000000000",
      amount: 100,
    }).expect(404);
  });

  it("requires login (401)", async () => {
    await request(server).post("/transfers").send({}).expect(401);
  });
});

describe("idempotency", () => {
  const key = "asha-pays-ravi-001";

  it("a retry returns the first result and moves no extra money", async () => {
    const body = {
      fromAccountId: ashaAccount,
      toAccountId: raviAccount,
      amount: 20_000,
      idempotencyKey: key,
    };
    const first = await send(asha, body).expect(201);
    const retry = await send(asha, body).expect(200);
    expect(retry.body.replayed).toBe(true);
    expect(retry.body.transaction.id).toBe(first.body.transaction.id);
    expect(await balanceOf(server, asha, ashaAccount)).toBe(80_000);
  });

  it("a retry still works after the money has been spent", async () => {
    const body = {
      fromAccountId: ashaAccount,
      toAccountId: raviAccount,
      amount: 100_000,
      idempotencyKey: key,
    };
    await send(asha, body).expect(201); // balance is now 0
    const retry = await send(asha, body).expect(200); // must NOT say "insufficient funds"
    expect(retry.body.replayed).toBe(true);
  });

  it("the same key with a different amount is refused (409)", async () => {
    await send(asha, {
      fromAccountId: ashaAccount,
      toAccountId: raviAccount,
      amount: 100,
      idempotencyKey: key,
    }).expect(201);
    const res = await send(asha, {
      fromAccountId: ashaAccount,
      toAccountId: raviAccount,
      amount: 999,
      idempotencyKey: key,
    }).expect(409);
    expect(res.body.error.code).toBe("IDEMPOTENCY_KEY_REUSED");
  });
});

// ─── The tests that prove the locking works ───────────────────────────────────
// Promise.all fires every request at the same moment, like an attacker would.
describe("concurrency", () => {
  it("50 simultaneous ₹10 transfers from ₹100 → exactly 10 succeed, never negative", async () => {
    const wallet = await openAccount(server, asha);
    await deposit(server, admin, wallet, 10_000); // ₹100

    const results = await Promise.all(
      Array.from({ length: 50 }, () =>
        send(asha, { fromAccountId: wallet, toAccountId: raviAccount, amount: 1_000 }),
      ),
    );

    const statuses = results.map((r) => r.status);
    expect(statuses.filter((s) => s === 201)).toHaveLength(10);
    expect(statuses.filter((s) => s === 409)).toHaveLength(40);
    expect(await balanceOf(server, asha, wallet)).toBe(0);
  });

  // A race only shows up when two requests overlap at exactly the wrong moment, which
  // on a fast machine doesn't happen every time. So we attack 10 times, and every
  // request tries to spend the WHOLE balance: any overlap at all would overdraw.
  // (Checked: with the FOR UPDATE lock removed, this test fails.)
  it("30 requests each spending the full balance, 10 rounds → 1 winner per round", async () => {
    for (let round = 1; round <= 10; round++) {
      const wallet = await openAccount(server, asha);
      await deposit(server, admin, wallet, 10_000); // ₹100

      const results = await Promise.all(
        Array.from({ length: 30 }, () =>
          send(asha, { fromAccountId: wallet, toAccountId: raviAccount, amount: 10_000 }),
        ),
      );

      const winners = results.filter((r) => r.status === 201).length;
      expect(winners, `round ${round}`).toBe(1);
      expect(await balanceOf(server, asha, wallet), `round ${round}`).toBe(0);
    }
  });

  it("the same request sent 20 times at once moves money only once", async () => {
    const body = {
      fromAccountId: ashaAccount,
      toAccountId: raviAccount,
      amount: 1_000,
      idempotencyKey: "double-click",
    };

    const results = await Promise.all(Array.from({ length: 20 }, () => send(asha, body)));

    const statuses = results.map((r) => r.status);
    expect(statuses.filter((s) => s === 201)).toHaveLength(1);
    expect(statuses.filter((s) => s === 200)).toHaveLength(19);
    expect(await balanceOf(server, asha, ashaAccount)).toBe(99_000);
  });

  it("opposite transfers at the same time don't deadlock", async () => {
    await deposit(server, admin, raviAccount, 100_000);

    const results = await Promise.all(
      Array.from({ length: 20 }, () => [
        send(asha, { fromAccountId: ashaAccount, toAccountId: raviAccount, amount: 100 }),
        send(ravi, { fromAccountId: raviAccount, toAccountId: ashaAccount, amount: 100 }),
      ]).flat(),
    );

    expect(results.every((r) => r.status === 201)).toBe(true);
    // 20 × ₹1 each way cancels out: both end where they started.
    expect(await balanceOf(server, asha, ashaAccount)).toBe(100_000);
    expect(await balanceOf(server, ravi, raviAccount)).toBe(100_000);
  });
});
