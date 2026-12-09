import { sql } from "drizzle-orm";
import {
  bigint,
  char,
  check,
  index,
  pgEnum,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";

// ─── Enums: columns that may only hold one of a fixed list of values ───

export const userRole = pgEnum("user_role", ["USER", "ADMIN"]);
export const accountType = pgEnum("account_type", ["USER", "SYSTEM"]);
export const accountStatus = pgEnum("account_status", ["ACTIVE", "FROZEN", "CLOSED"]);
export const transactionType = pgEnum("transaction_type", ["DEPOSIT", "TRANSFER"]);

// ─── users: one row per person who signs up ───

export const users = pgTable("users", {
  // Random unique id, created by PostgreSQL. Hard to guess, unlike 1, 2, 3...
  id: uuid("id").primaryKey().defaultRandom(),

  // unique() = the database itself refuses two users with the same email.
  email: text("email").notNull().unique(),

  // We NEVER store the real password, only a one-way bcrypt hash of it.
  passwordHash: text("password_hash").notNull(),

  // Everyone starts as USER. Admins are promoted by hand (npm run make-admin).
  role: userRole("role").notNull().default("USER"),

  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

// ─── accounts: a "wallet" that holds money. A user can have several. ───
// There is NO balance column. The balance is always calculated from ledger_entries.

export const accounts = pgTable(
  "accounts",
  {
    id: uuid("id").primaryKey().defaultRandom(),

    // USER = belongs to a person. SYSTEM = the bank's own account, where deposits come from.
    type: accountType("type").notNull().default("USER"),

    // Who owns it. Empty (null) only for SYSTEM accounts.
    // references() = must point to a real user (a "foreign key").
    userId: uuid("user_id").references(() => users.id),

    // 3-letter currency code, e.g. "INR".
    currency: char("currency", { length: 3 }).notNull().default("INR"),

    status: accountStatus("status").notNull().default("ACTIVE"),

    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    // Rule enforced BY THE DATABASE: user accounts must have an owner, system accounts must not.
    check("accounts_owner_matches_type", sql`(${t.type} = 'USER') = (${t.userId} IS NOT NULL)`),
    // Fast lookup of "all accounts of this user".
    index("accounts_user_id_idx").on(t.userId),
    // Only ONE system account per currency.
    uniqueIndex("accounts_one_system_per_currency")
      .on(t.currency)
      .where(sql`${t.type} = 'SYSTEM'`),
  ],
);

// ─── transactions: one row per money movement ("Asha paid Ravi ₹100") ───

export const transactions = pgTable(
  "transactions",
  {
    id: uuid("id").primaryKey().defaultRandom(),

    // Sent by the client. If the same request arrives twice (e.g. a retry after a
    // network glitch), the UNIQUE rule stops the money from moving twice.
    idempotencyKey: text("idempotency_key").notNull().unique(),

    type: transactionType("type").notNull(),
    fromAccountId: uuid("from_account_id")
      .notNull()
      .references(() => accounts.id),
    toAccountId: uuid("to_account_id")
      .notNull()
      .references(() => accounts.id),

    // Money is stored in PAISE as a whole number: ₹105.50 → 10550. Never decimals.
    // mode "number" = give it to us as a JS number (safe up to ~₹90 trillion).
    amount: bigint("amount", { mode: "number" }).notNull(),

    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    check("transactions_amount_positive", sql`${t.amount} > 0`),
    check("transactions_different_accounts", sql`${t.fromAccountId} <> ${t.toAccountId}`),
  ],
);

// ─── ledger_entries: the money record. Every transaction writes exactly TWO rows: ───
//   -amount on the account money leaves   (debit)
//   +amount on the account money enters   (credit)
// So the entries of every transaction add up to 0: money is never created or lost.
// Rows are only ever INSERTED, never updated or deleted.

export const ledgerEntries = pgTable(
  "ledger_entries",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    transactionId: uuid("transaction_id")
      .notNull()
      .references(() => transactions.id),
    accountId: uuid("account_id")
      .notNull()
      .references(() => accounts.id),
    amount: bigint("amount", { mode: "number" }).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    check("ledger_entries_amount_not_zero", sql`${t.amount} <> 0`),
    // Balance = SUM of an account's entries, so we need to find them fast.
    index("ledger_entries_account_id_idx").on(t.accountId),
  ],
);
