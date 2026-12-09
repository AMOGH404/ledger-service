import { Router } from "express";
import { requireAuth } from "../../middleware/requireAuth.js";
import { requireRole } from "../../middleware/requireRole.js";
import * as admin from "./admin.controller.js";

export const adminRouter = Router();

// Two guards, in order: are you logged in (401)? Are you an admin (403)?
adminRouter.use(requireAuth, requireRole("ADMIN"));

adminRouter.post("/deposits", admin.deposit); // POST /admin/deposits
