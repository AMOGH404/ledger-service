import { eq, inArray, sql } from "drizzle-orm";
import { db } from "../../db/client.js";
import { accounts, ledgerEntries, transactions } from "../../db/schema.js";
import { AppError, isUniqueViolation } from "../../lib/errors.js";
import type { TransferInput } from "./transfers.schema.js";

type Transaction = typeof transactions.$inferSelect;
type TransferResult = { transaction: Transaction; replayed: boolean };

// Is a stored transaction the SAME request as this one? (Used for idempotent retries.)
function isSameTransfer(existing: Transaction, input: TransferInput): boolean {
  return (
    existing.type === "TRANSFER" &&
    existing.fromAccountId === input.fromAccountId &&
    existing.toAccountId === input.toAccountId &&
    existing.amount === input.amount
  );
}

async function findByIdempotencyKey(
  runner: Pick<typeof db, "select">,
  key: string,
): Promise<Transaction | undefined> {
  const [existing] = await runner
    .select()
    .from(transactions)
    .where(eq(transactions.idempotencyKey, key));
  return existing;
}

// Moves money from one of the user's accounts to any active account.
// Everything happens inside ONE database transaction: all steps succeed, or none do.
export async function transfer(userId: string, input: TransferInput): Promise<TransferResult> {
  try {
    return await db.transaction(async (tx) => {
      // ── 1. LOCK both accounts ──────────────────────────────────────────────
      // FOR UPDATE: any other transfer touching these accounts must WAIT here until we
      // commit. That's what stops two transfers from spending the same money at once.
      // ORDER BY id: everyone locks in the same order, so two opposite transfers
      // (Asha→Ravi and Ravi→Asha at the same moment) can't deadlock.
      const locked = await tx
        .select()
        .from(accounts)
        .where(inArray(accounts.id, [input.fromAccountId, input.toAccountId]))
        .orderBy(accounts.id)
        .for("update");

      const from = locked.find((a) => a.id === input.fromAccountId);
      const to = locked.find((a) => a.id === input.toAccountId);

      // ── 2. The sender's account must belong to the logged-in user ──────────
      // This is the check the tutorial was missing. 404 (not 403) so we don't
      // reveal that someone else's account exists.
      if (!from || from.type !== "USER" || from.userId !== userId) {
        throw new AppError(404, "ACCOUNT_NOT_FOUND", "Account not found");
      }

      // ── 3. Retry of an earlier request? ───────────────────────────────────
      // Checked AFTER the lock: if an identical request was running at the same
      // moment, we waited for it above, so its transaction is visible now.
      // Checked BEFORE the balance: a retry of a transfer that already spent the
      // money must get the original result back, not "insufficient funds".
      const existing = await findByIdempotencyKey(tx, input.idempotencyKey);
      if (existing) {
        if (!isSameTransfer(existing, input)) {
          throw new AppError(
            409,
            "IDEMPOTENCY_KEY_REUSED",
            "This idempotency key was already used for a different request",
          );
        }
        return { transaction: existing, replayed: true };
      }

      // ── 4. Account checks ─────────────────────────────────────────────────
      if (from.status !== "ACTIVE") {
        throw new AppError(409, "ACCOUNT_NOT_ACTIVE", "Your account is not active");
      }
      if (!to || to.type !== "USER") {
        throw new AppError(404, "ACCOUNT_NOT_FOUND", "Receiving account not found");
      }
      if (to.status !== "ACTIVE") {
        throw new AppError(409, "ACCOUNT_NOT_ACTIVE", "Receiving account is not active");
      }
      if (to.currency !== from.currency) {
        throw new AppError(409, "CURRENCY_MISMATCH", "Accounts use different currencies");
      }

      // ── 5. Enough money? ──────────────────────────────────────────────────
      // Uses `tx` (inside the lock), so no other transfer can change this balance
      // between this check and our insert below.
      const [row] = await tx
        .select({
          balance: sql<number>`coalesce(sum(${ledgerEntries.amount}), 0)`.mapWith(Number),
        })
        .from(ledgerEntries)
        .where(eq(ledgerEntries.accountId, from.id));
      if ((row?.balance ?? 0) < input.amount) {
        throw new AppError(409, "INSUFFICIENT_FUNDS", "Not enough money in your account");
      }

      // ── 6. Record the transfer ────────────────────────────────────────────
      const [created] = await tx
        .insert(transactions)
        .values({
          idempotencyKey: input.idempotencyKey,
          type: "TRANSFER",
          fromAccountId: from.id,
          toAccountId: to.id,
          amount: input.amount,
        })
        .returning();

      // ── 7. Double entry: money leaves one account and enters the other ────
      await tx.insert(ledgerEntries).values([
        { transactionId: created!.id, accountId: from.id, amount: -input.amount },
        { transactionId: created!.id, accountId: to.id, amount: input.amount },
      ]);

      return { transaction: created!, replayed: false };
    });
  } catch (err) {
    // ── 8. Safety net ───────────────────────────────────────────────────────
    // Two requests with the same key but DIFFERENT accounts don't lock the same rows,
    // so step 3 can miss each other. The UNIQUE rule on idempotency_key still lets
    // only one win. The loser lands here.
    if (!isUniqueViolation(err)) throw err;

    const existing = await findByIdempotencyKey(db, input.idempotencyKey);
    if (existing && isSameTransfer(existing, input)) {
      return { transaction: existing, replayed: true };
    }
    throw new AppError(
      409,
      "IDEMPOTENCY_KEY_REUSED",
      "This idempotency key was already used for a different request",
    );
  }
}
