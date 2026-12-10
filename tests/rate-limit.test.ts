import type { Server } from "node:http";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

// Each test FILE gets fresh modules, so we can set a tiny limit for this file only,
// BEFORE the app (and env.ts) is loaded. That's why the imports below are dynamic.
process.env.AUTH_RATE_LIMIT_MAX = "3";
const { createApp } = await import("../src/app.js");
const { pool } = await import("../src/db/client.js");

let server: Server;
beforeAll(() => {
  server = createApp().listen(0);
});
afterAll(async () => {
  server.close();
  await pool.end();
});

describe("login rate limiting", () => {
  it("blocks the 4th attempt within 15 minutes with 429", async () => {
    const guess = { email: "victim@example.com", password: "guess-number-x" };
    for (let i = 0; i < 3; i++) {
      await request(server).post("/auth/login").send(guess).expect(401);
    }
    const blocked = await request(server).post("/auth/login").send(guess).expect(429);
    expect(blocked.body.error.code).toBe("TOO_MANY_REQUESTS");
    // Tells the client when it may try again.
    expect(blocked.headers).toHaveProperty("ratelimit");
  });
});
