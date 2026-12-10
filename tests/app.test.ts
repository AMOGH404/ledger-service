import type { Server } from "node:http";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { pool } from "../src/db/client.js";
import { startServer } from "./helpers.js";

let server: Server;
beforeAll(() => {
  server = startServer();
});
afterAll(async () => {
  server.close();
  await pool.end();
});

describe("app-wide behaviour", () => {
  it("GET /health reports the database is up", async () => {
    const res = await request(server).get("/health").expect(200);
    expect(res.body).toEqual({ ok: true, db: "up" });
  });

  it("gives every response a request id, or keeps a safe one the client sent", async () => {
    const generated = await request(server).get("/health");
    expect(generated.headers["x-request-id"]).toMatch(/^[0-9a-f-]{36}$/);

    const kept = await request(server).get("/health").set("X-Request-Id", "my-trace-123");
    expect(kept.headers["x-request-id"]).toBe("my-trace-123");

    // Spaces and symbols could be used to fake extra log lines, so they're replaced.
    const unsafe = await request(server).get("/health").set("X-Request-Id", "bad id <script>");
    expect(unsafe.headers["x-request-id"]).toMatch(/^[0-9a-f-]{36}$/);
  });

  it("sends security headers", async () => {
    const res = await request(server).get("/health");
    expect(res.headers["x-content-type-options"]).toBe("nosniff");
    expect(res.headers).not.toHaveProperty("x-powered-by"); // don't advertise "Express"
  });

  it("serves the API docs", async () => {
    const spec = await request(server).get("/openapi.json").expect(200);
    expect(Object.keys(spec.body.paths)).toEqual(
      expect.arrayContaining(["/auth/login", "/accounts", "/transfers", "/admin/deposits"]),
    );
    const page = await request(server).get("/docs/").expect(200);
    expect(page.text).toContain("swagger-ui");
  });

  it("unknown routes return 404", async () => {
    await request(server).get("/does-not-exist").expect(404);
  });
});
