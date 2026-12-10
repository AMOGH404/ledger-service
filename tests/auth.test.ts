import type { Server } from "node:http";
import request from "supertest";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { pool } from "../src/db/client.js";
import { resetDb, startServer } from "./helpers.js";

let server: Server;
beforeAll(() => {
  server = startServer();
});
beforeEach(resetDb);
afterAll(async () => {
  server.close();
  await pool.end();
});

const asha = { email: "asha@example.com", password: "password123" };

describe("POST /auth/register", () => {
  it("creates a user and never returns the password hash", async () => {
    const res = await request(server).post("/auth/register").send(asha).expect(201);
    expect(res.body.user.email).toBe("asha@example.com");
    expect(res.body.user).not.toHaveProperty("passwordHash");
  });

  it("cleans up the email (trim + lowercase)", async () => {
    const res = await request(server)
      .post("/auth/register")
      .send({ email: "  ASHA@Example.com ", password: "password123" })
      .expect(201);
    expect(res.body.user.email).toBe("asha@example.com");
  });

  it("rejects a duplicate email with 409", async () => {
    await request(server).post("/auth/register").send(asha).expect(201);
    const res = await request(server).post("/auth/register").send(asha).expect(409);
    expect(res.body.error.code).toBe("EMAIL_TAKEN");
  });

  it("rejects a bad email and a short password with 400", async () => {
    const res = await request(server)
      .post("/auth/register")
      .send({ email: "nope", password: "short" })
      .expect(400);
    expect(res.body.error.details.fieldErrors).toHaveProperty("email");
    expect(res.body.error.details.fieldErrors).toHaveProperty("password");
  });

  it("ignores a role sent by the client (nobody can sign up as ADMIN)", async () => {
    await request(server)
      .post("/auth/register")
      .send({ ...asha, role: "ADMIN" })
      .expect(201);
    const login = await request(server).post("/auth/login").send(asha).expect(200);
    const me = await request(server)
      .get("/auth/me")
      .set("Authorization", `Bearer ${login.body.token}`)
      .expect(200);
    expect(me.body.user.role).toBe("USER");
  });
});

describe("POST /auth/login", () => {
  beforeEach(async () => {
    await request(server).post("/auth/register").send(asha).expect(201);
  });

  it("returns a token for the right password", async () => {
    const res = await request(server).post("/auth/login").send(asha).expect(200);
    expect(res.body.token).toEqual(expect.any(String));
  });

  it("gives the SAME error for a wrong password and an unknown email", async () => {
    const wrongPassword = await request(server)
      .post("/auth/login")
      .send({ ...asha, password: "wrong-password" })
      .expect(401);
    const unknownEmail = await request(server)
      .post("/auth/login")
      .send({ email: "nobody@example.com", password: "password123" })
      .expect(401);
    expect(wrongPassword.body).toEqual(unknownEmail.body);
  });
});

describe("GET /auth/me", () => {
  it("returns the user for a valid token", async () => {
    await request(server).post("/auth/register").send(asha).expect(201);
    const login = await request(server).post("/auth/login").send(asha).expect(200);
    const res = await request(server)
      .get("/auth/me")
      .set("Authorization", `Bearer ${login.body.token}`)
      .expect(200);
    expect(res.body.user.email).toBe("asha@example.com");
  });

  it("rejects a missing token and a fake token with 401", async () => {
    await request(server).get("/auth/me").expect(401);
    await request(server).get("/auth/me").set("Authorization", "Bearer abc.def.ghi").expect(401);
  });
});
