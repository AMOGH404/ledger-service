import { and, eq } from "drizzle-orm";
import { db } from "../../db/client.js";
import { accounts, ledgerEntries, transactions } from "../../db/schema.js";
import { AppError, isUniqueViolation } from "../../lib/errors.js";
import type { DepositInput } from "./admin.schema.js";

type Transaction = typeof transactions.$inferSelect;

// Admin adds money to a user's account. The money comes FROM the system account,
// so the books always balance: system goes -X, user goes +X, total change = 0.
export async function deposit(
  input: DepositInput,
): Promise<{ transaction: Transaction; replayed: boolean }> {
  try {
    // db.transaction = ALL of these steps succeed together, or NONE of them happen.
    // If anything throws halfway, PostgreSQL undoes everything (a "rollback").
    const transaction = await db.transaction(async (tx) => {
      const [to] = await tx.select().from(accounts).where(eq(accounts.id, input.accountId));
      if (!to || to.type !== "USER") {
        throw new AppError(404, "ACCOUNT_NOT_FOUND", "Account not found");
      }
      if (to.status !== "ACTIVE") {
        throw new AppError(409, "ACCOUNT_NOT_ACTIVE", "Account is not active");
      }

      const [system] = await tx
        .select()
        .from(accounts)
        .where(and(eq(accounts.type, "SYSTEM"), eq(accounts.currency, to.currency)));
      if (!system) {
        throw new Error(`No SYSTEM account for ${to.currency}. Run: npm run db:seed`);
      }

      // 1. Record the movement. Fails with a unique violation if the key was used before.
      const [created] = await tx
        .insert(transactions)
        .values({
          idempotencyKey: input.idempotencyKey,
          type: "DEPOSIT",
          fromAccountId: system.id,
          toAccountId: to.id,
          amount: input.amount,
        })
        .returning();

      // 2. Write both sides of the double entry. They always add up to zero.
      await tx.insert(ledgerEntries).values([
        { transactionId: created!.id, accountId: system.id, amount: -input.amount },
        { transactionId: created!.id, accountId: to.id, amount: input.amount },
      ]);

      return created!;
    });
    return { transaction, replayed: false };
  } catch (err) {
    if (!isUniqueViolation(err)) throw err;

    // Same idempotency key seen before: return the original instead of moving money again.
    const [existing] = await db
      .select()
      .from(transactions)
      .where(eq(transactions.idempotencyKey, input.idempotencyKey));

    // Same key but a DIFFERENT request is a client bug. Refuse rather than guess.
    if (
      !existing ||
      existing.type !== "DEPOSIT" ||
      existing.toAccountId !== input.accountId ||
      existing.amount !== input.amount
    ) {
      throw new AppError(
        409,
        "IDEMPOTENCY_KEY_REUSED",
        "This idempotency key was already used for a different request",
      );
    }
    return { transaction: existing, replayed: true };
  }
}
