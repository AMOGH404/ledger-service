import type { Server } from "node:http";
import request from "supertest";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { pool } from "../src/db/client.js";
import { balanceOf, deposit, openAccount, resetDb, signUp, startServer } from "./helpers.js";

let server: Server;
let admin: string;
let asha: string;
let ravi: string;

beforeAll(() => {
  server = startServer();
});
beforeEach(async () => {
  await resetDb();
  admin = await signUp(server, "admin@example.com", "ADMIN");
  asha = await signUp(server, "asha@example.com");
  ravi = await signUp(server, "ravi@example.com");
});
afterAll(async () => {
  server.close();
  await pool.end();
});

describe("accounts", () => {
  it("a new account starts at balance 0", async () => {
    const id = await openAccount(server, asha);
    expect(await balanceOf(server, asha, id)).toBe(0);
  });

  it("lists only MY accounts", async () => {
    await openAccount(server, asha);
    await openAccount(server, asha);
    await openAccount(server, ravi);
    const res = await request(server)
      .get("/accounts")
      .set("Authorization", `Bearer ${asha}`)
      .expect(200);
    expect(res.body.accounts).toHaveLength(2);
  });

  it("hides other people's accounts with 404", async () => {
    const ashaAccount = await openAccount(server, asha);
    await request(server)
      .get(`/accounts/${ashaAccount}`)
      .set("Authorization", `Bearer ${ravi}`)
      .expect(404);
  });

  it("requires login", async () => {
    await request(server).get("/accounts").expect(401);
  });
});

describe("POST /admin/deposits", () => {
  it("lets an admin add money", async () => {
    const id = await openAccount(server, asha);
    await deposit(server, admin, id, 100_000);
    expect(await balanceOf(server, asha, id)).toBe(100_000);
  });

  it("refuses normal users with 403", async () => {
    const id = await openAccount(server, asha);
    await request(server)
      .post("/admin/deposits")
      .set("Authorization", `Bearer ${asha}`)
      .send({ accountId: id, amount: 100, idempotencyKey: "deposit-by-user" })
      .expect(403);
  });

  it("does not add money twice for the same idempotency key", async () => {
    const id = await openAccount(server, asha);
    const body = { accountId: id, amount: 5_000, idempotencyKey: "same-deposit-key" };
    const auth = { Authorization: `Bearer ${admin}` };
    await request(server).post("/admin/deposits").set(auth).send(body).expect(201);
    const again = await request(server).post("/admin/deposits").set(auth).send(body).expect(200);
    expect(again.body.replayed).toBe(true);
    expect(await balanceOf(server, asha, id)).toBe(5_000);
  });

  it.each([-100, 0, 10.5, "100"])("rejects amount %s with 400", async (amount) => {
    const id = await openAccount(server, asha);
    await request(server)
      .post("/admin/deposits")
      .set("Authorization", `Bearer ${admin}`)
      .send({ accountId: id, amount, idempotencyKey: `bad-amount-${String(amount)}` })
      .expect(400);
  });
});
