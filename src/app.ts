import express, { type Express } from "express";
import { pool } from "./db/client.js";
import { errorHandler } from "./middleware/errorHandler.js";
import { accountsRouter } from "./modules/accounts/accounts.routes.js";
import { adminRouter } from "./modules/admin/admin.routes.js";
import { authRouter } from "./modules/auth/auth.routes.js";
import { transfersRouter } from "./modules/transfers/transfers.routes.js";

export function createApp(): Express {
  const app = express();

  app.use(express.json()); // turn JSON request bodies into req.body objects

  app.get("/health", async (_req, res) => {
    await pool.query("SELECT 1");
    res.json({ ok: true, db: "up" });
  });

  app.use("/auth", authRouter); // all auth URLs start with /auth
  app.use("/accounts", accountsRouter);
  app.use("/admin", adminRouter);
  app.use("/transfers", transfersRouter);

  app.use(errorHandler); // must be LAST, so it catches errors from everything above

  return app;
}
