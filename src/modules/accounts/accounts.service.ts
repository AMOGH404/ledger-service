import { and, eq, sql } from "drizzle-orm";
import { db } from "../../db/client.js";
import { accounts, ledgerEntries } from "../../db/schema.js";
import { AppError } from "../../lib/errors.js";

// The balance is never stored. It is the SUM of all ledger entries of the account.
// COALESCE(..., 0) turns "no entries yet" (NULL) into 0.
// PostgreSQL returns SUM of bigint as text, so mapWith(Number) converts it back.
const balanceSql = sql<number>`coalesce(sum(${ledgerEntries.amount}), 0)`.mapWith(Number);

const accountColumns = {
  id: accounts.id,
  currency: accounts.currency,
  status: accounts.status,
  createdAt: accounts.createdAt,
};

export async function createAccount(userId: string, currency: string) {
  const [account] = await db
    .insert(accounts)
    .values({ type: "USER", userId, currency })
    .returning(accountColumns);
  return { ...account!, balance: 0 };
}

// All of a user's accounts with their balances, in ONE query:
//   SELECT a.*, COALESCE(SUM(e.amount), 0) AS balance
//   FROM accounts a LEFT JOIN ledger_entries e ON e.account_id = a.id
//   WHERE a.user_id = $1 GROUP BY a.id
// LEFT JOIN keeps accounts that have no entries yet (they show balance 0).
export async function listAccounts(userId: string) {
  return db
    .select({ ...accountColumns, balance: balanceSql })
    .from(accounts)
    .leftJoin(ledgerEntries, eq(ledgerEntries.accountId, accounts.id))
    .where(eq(accounts.userId, userId))
    .groupBy(accounts.id)
    .orderBy(accounts.createdAt);
}

export async function getAccountWithBalance(userId: string, accountId: string) {
  const [account] = await db
    .select({ ...accountColumns, balance: balanceSql })
    .from(accounts)
    .leftJoin(ledgerEntries, eq(ledgerEntries.accountId, accounts.id))
    // Ownership check is part of the query: someone else's account simply isn't found.
    .where(and(eq(accounts.id, accountId), eq(accounts.userId, userId)))
    .groupBy(accounts.id);

  // 404, not 403: we don't even confirm that someone else's account exists.
  if (!account) {
    throw new AppError(404, "ACCOUNT_NOT_FOUND", "Account not found");
  }
  return account;
}
