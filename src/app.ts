import { randomUUID } from "node:crypto";
import express, { type Express } from "express";
import helmet from "helmet";
import { pinoHttp } from "pino-http";
import swaggerUi from "swagger-ui-express";
import { env } from "./config/env.js";
import { pool } from "./db/client.js";
import { openApiSpec } from "./docs/openapi.js";
import { logger } from "./lib/logger.js";
import { errorHandler } from "./middleware/errorHandler.js";
import { accountsRouter } from "./modules/accounts/accounts.routes.js";
import { adminRouter } from "./modules/admin/admin.routes.js";
import { authRouter } from "./modules/auth/auth.routes.js";
import { transfersRouter } from "./modules/transfers/transfers.routes.js";

// A client may send its own X-Request-Id (letters, digits, dashes only); otherwise we make one.
const SAFE_REQUEST_ID = /^[A-Za-z0-9-]{1,64}$/;

export function createApp(): Express {
  const app = express();

  // Behind a hosting proxy, use the real client IP (for rate limiting). See TRUST_PROXY in env.ts.
  app.set("trust proxy", env.TRUST_PROXY);

  // Security headers (e.g. stop the browser guessing file types, block being framed by other sites).
  app.use(helmet());

  // Log every request with a unique id. The id is also sent back in the X-Request-Id header,
  // so a user reporting a problem can give you the id and you can find their exact request.
  app.use(
    pinoHttp({
      logger,
      genReqId: (req, res) => {
        const incoming = req.headers["x-request-id"];
        const id =
          typeof incoming === "string" && SAFE_REQUEST_ID.test(incoming) ? incoming : randomUUID();
        res.setHeader("X-Request-Id", id);
        return id;
      },
    }),
  );

  app.use(express.json()); // turn JSON request bodies into req.body objects

  app.get("/health", async (_req, res) => {
    await pool.query("SELECT 1");
    res.json({ ok: true, db: "up" });
  });

  // API docs: interactive page at /docs, raw description at /openapi.json.
  app.get("/openapi.json", (_req, res) => {
    res.json(openApiSpec);
  });
  app.use("/docs", swaggerUi.serve, swaggerUi.setup(openApiSpec));

  app.use("/auth", authRouter); // all auth URLs start with /auth
  app.use("/accounts", accountsRouter);
  app.use("/admin", adminRouter);
  app.use("/transfers", transfersRouter);

  app.use(errorHandler); // must be LAST, so it catches errors from everything above

  return app;
}
