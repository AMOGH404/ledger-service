import { pgTable, text, timestamp, uuid } from "drizzle-orm/pg-core";

// One row per person who signs up.
export const users = pgTable("users", {
  // Random unique id, created by PostgreSQL. Hard to guess, unlike 1, 2, 3...
  id: uuid("id").primaryKey().defaultRandom(),

  // unique() = the database itself refuses two users with the same email.
  email: text("email").notNull().unique(),

  // We NEVER store the real password, only a one-way bcrypt hash of it.
  passwordHash: text("password_hash").notNull(),

  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});
