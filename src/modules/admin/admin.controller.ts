import type { Request, Response } from "express";
import { DepositSchema } from "./admin.schema.js";
import * as adminService from "./admin.service.js";

export async function deposit(req: Request, res: Response) {
  const input = DepositSchema.parse(req.body);
  const { transaction, replayed } = await adminService.deposit(input);
  // 201 = new money moved. 200 = "already done earlier, here's that result".
  res.status(replayed ? 200 : 201).json({ transaction, replayed });
}
