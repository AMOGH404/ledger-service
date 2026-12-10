import { z } from "zod";
import { AmountSchema } from "../../lib/money.js";

export const TransferSchema = z
  .object({
    fromAccountId: z.uuid(), // must be one of YOUR accounts (the service checks this)
    toAccountId: z.uuid(), //   anyone's ACTIVE account
    amount: AmountSchema, //    positive whole paise, e.g. 20000 = ₹200
    idempotencyKey: z.string().min(8).max(100),
  })
  // A rule about two fields together: you can't send money to the same account.
  .refine((t) => t.fromAccountId !== t.toAccountId, {
    message: "Cannot transfer to the same account",
    path: ["toAccountId"],
  });

export type TransferInput = z.infer<typeof TransferSchema>;
