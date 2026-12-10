import { rateLimit } from "express-rate-limit";
import { env } from "../config/env.js";
import { AppError } from "../lib/errors.js";

// Without this, an attacker could try millions of passwords against one email.
// After AUTH_RATE_LIMIT_MAX attempts from the same IP in 15 minutes → 429 Too Many Requests.
export const authRateLimit = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: env.AUTH_RATE_LIMIT_MAX,
  standardHeaders: "draft-8", // tells the client how many attempts are left (RateLimit header)
  legacyHeaders: false,
  // Use our usual error shape instead of the library's plain-text message.
  handler: (_req, _res, next) => {
    next(new AppError(429, "TOO_MANY_REQUESTS", "Too many attempts. Please try again later."));
  },
});
