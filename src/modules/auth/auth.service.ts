import bcrypt from "bcryptjs";
import { eq } from "drizzle-orm";
import jwt from "jsonwebtoken";
import { env } from "../../config/env.js";
import { db } from "../../db/client.js";
import { users } from "../../db/schema.js";
import { AppError, isUniqueViolation } from "../../lib/errors.js";
import type { Credentials } from "./auth.schema.js";

// Work factor: bcrypt runs 2^12 rounds. Slow on purpose, so stolen hashes are hard to crack.
const BCRYPT_ROUNDS = 12;

// A real hash of a random password. Used when the email doesn't exist (explained in login).
const DUMMY_HASH = bcrypt.hashSync("dummy-password-for-timing", BCRYPT_ROUNDS);

// What we're willing to send back about a user. Note: no passwordHash.
export type PublicUser = { id: string; email: string; createdAt: Date };

export async function register({ email, password }: Credentials): Promise<PublicUser> {
  const passwordHash = await bcrypt.hash(password, BCRYPT_ROUNDS);

  try {
    const [user] = await db
      .insert(users)
      .values({ email, passwordHash })
      .returning({ id: users.id, email: users.email, createdAt: users.createdAt });
    return user!;
  } catch (err) {
    // We don't check "does this email exist?" first: two sign-ups at the same moment
    // could both pass that check. The UNIQUE rule in the database is the real guard.
    if (isUniqueViolation(err)) {
      throw new AppError(409, "EMAIL_TAKEN", "Email is already registered");
    }
    throw err;
  }
}

export async function login({ email, password }: Credentials): Promise<{ token: string }> {
  const [user] = await db.select().from(users).where(eq(users.email, email)).limit(1);

  // Always run bcrypt, even for an unknown email. Otherwise "unknown email" answers
  // much faster than "wrong password", and attackers could detect which emails exist.
  const ok = await bcrypt.compare(password, user?.passwordHash ?? DUMMY_HASH);

  // Same message for both cases, for the same reason.
  if (!user || !ok) {
    throw new AppError(401, "INVALID_CREDENTIALS", "Email or password is incorrect");
  }

  // The token says "this is user <id>, with role <role>", signed with our secret so
  // nobody can fake it. Note: if an admin's role changes, old tokens keep the old role
  // until they expire (1 hour). That's the price of not checking the database every time.
  const token = jwt.sign({ sub: user.id, email: user.email, role: user.role }, env.JWT_SECRET, {
    algorithm: "HS256",
    expiresIn: env.JWT_EXPIRES_IN_SECONDS,
  });
  return { token };
}
