import { z } from "zod";
import { AmountSchema } from "../../lib/money.js";

export const DepositSchema = z.object({
  accountId: z.uuid(),
  amount: AmountSchema, // paise, e.g. 100000 = ₹1,000
  // A unique string the client makes up per deposit (e.g. a UUID). Sending the same
  // key again returns the first result instead of depositing twice.
  idempotencyKey: z.string().min(8).max(100),
});

export type DepositInput = z.infer<typeof DepositSchema>;
