import type { Request, Response } from "express";
import { AccountIdParamsSchema, CreateAccountSchema } from "./accounts.schema.js";
import * as accountsService from "./accounts.service.js";

// req.user! — the "!" tells TypeScript "this can't be empty here", which is true
// because requireAuth always runs before these handlers (see accounts.routes.ts).

export async function create(req: Request, res: Response) {
  const { currency } = CreateAccountSchema.parse(req.body ?? {});
  const account = await accountsService.createAccount(req.user!.id, currency);
  res.status(201).json({ account });
}

export async function list(req: Request, res: Response) {
  const accounts = await accountsService.listAccounts(req.user!.id);
  res.json({ accounts });
}

export async function getOne(req: Request, res: Response) {
  const { id } = AccountIdParamsSchema.parse(req.params);
  const account = await accountsService.getAccountWithBalance(req.user!.id, id);
  res.json({ account });
}
