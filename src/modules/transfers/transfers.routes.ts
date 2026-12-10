import { Router } from "express";
import { requireAuth } from "../../middleware/requireAuth.js";
import * as transfers from "./transfers.controller.js";

export const transfersRouter = Router();

transfersRouter.use(requireAuth);

transfersRouter.post("/", transfers.create); // POST /transfers → send money
