import type { Request, Response } from "express";
import { TransferSchema } from "./transfers.schema.js";
import * as transfersService from "./transfers.service.js";

export async function create(req: Request, res: Response) {
  const input = TransferSchema.parse(req.body);
  // The sender is ALWAYS the logged-in user from the token, never from the body.
  const { transaction, replayed } = await transfersService.transfer(req.user!.id, input);
  // 201 = money moved now. 200 = same idempotency key as before, nothing moved again.
  res.status(replayed ? 200 : 201).json({ transaction, replayed });
}
