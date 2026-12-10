import { Router } from "express";
import { authRateLimit } from "../../middleware/rateLimit.js";
import { requireAuth } from "../../middleware/requireAuth.js";
import * as auth from "./auth.controller.js";

// The "menu" for this feature: which URL runs which controller function.
export const authRouter = Router();

// authRateLimit runs first: too many attempts from one IP → 429 before any password check.
authRouter.post("/register", authRateLimit, auth.register);
authRouter.post("/login", authRateLimit, auth.login);
authRouter.get("/me", requireAuth, auth.me); // requireAuth runs first, like a guard at the door
