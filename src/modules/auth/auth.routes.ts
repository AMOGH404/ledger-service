import { Router } from "express";
import { requireAuth } from "../../middleware/requireAuth.js";
import * as auth from "./auth.controller.js";

// The "menu" for this feature: which URL runs which controller function.
export const authRouter = Router();

authRouter.post("/register", auth.register);
authRouter.post("/login", auth.login);
authRouter.get("/me", requireAuth, auth.me); // requireAuth runs first, like a guard at the door
