import { z } from "zod";

const EnvSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  PORT: z.coerce.number().int().positive().default(3000),
  DATABASE_URL: z.string().url(),
  // Used to sign login tokens. Anyone who knows it can fake a login, so keep it long and secret.
  JWT_SECRET: z.string().min(32),
  // How long a login token stays valid (3600 seconds = 1 hour).
  JWT_EXPIRES_IN_SECONDS: z.coerce.number().int().positive().default(3600),
  // How much detail the logs show: "debug" (a lot) → "info" → "warn" → "error" (only problems).
  LOG_LEVEL: z.enum(["debug", "info", "warn", "error"]).default("info"),
  // Max sign-up + login attempts per IP address every 15 minutes (slows down password guessing).
  AUTH_RATE_LIMIT_MAX: z.coerce.number().int().positive().default(20),
  // How many proxies sit in front of the app (Render, Heroku etc. use 1). Needed so the
  // rate limiter sees the user's real IP instead of the proxy's. 0 = none (local).
  TRUST_PROXY: z.coerce.number().int().min(0).default(0),
});

const parsed = EnvSchema.safeParse(process.env);

if (!parsed.success) {
  console.error("Invalid environment variables:", z.treeifyError(parsed.error));
  process.exit(1);
}

export const env = parsed.data;
