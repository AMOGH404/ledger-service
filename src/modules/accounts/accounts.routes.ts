import { Router } from "express";
import { requireAuth } from "../../middleware/requireAuth.js";
import * as accounts from "./accounts.controller.js";

export const accountsRouter = Router();

// Every accounts route needs a logged-in user, so the guard is applied to all of them at once.
accountsRouter.use(requireAuth);

accountsRouter.post("/", accounts.create); //   POST /accounts      → open a new account
accountsRouter.get("/", accounts.list); //      GET  /accounts      → my accounts + balances
accountsRouter.get("/:id", accounts.getOne); // GET  /accounts/<id> → one of my accounts
