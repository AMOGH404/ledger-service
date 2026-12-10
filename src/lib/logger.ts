import { pino } from "pino";
import { env } from "../config/env.js";

// One logger for the whole app. Logs are JSON lines, which hosting platforms can search:
//   {"level":30,"time":...,"reqId":"...","msg":"request completed","responseTime":12}
// In development they're printed in colour and easy to read instead (pino-pretty).
export const logger = pino({
  level: env.NODE_ENV === "test" ? "silent" : env.LOG_LEVEL,
  // Never write login tokens or cookies into the logs.
  redact: ["req.headers.authorization", "req.headers.cookie"],
  transport:
    env.NODE_ENV === "development"
      ? { target: "pino-pretty", options: { colorize: true, translateTime: "SYS:HH:MM:ss" } }
      : undefined,
});
