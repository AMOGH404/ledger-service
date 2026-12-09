import type { NextFunction, Request, Response } from "express";
import { AppError } from "../lib/errors.js";
import type { Role } from "./requireAuth.js";

// A guard that runs AFTER requireAuth. requireAuth answers "who are you?" (else 401).
// This answers "are you allowed?" (else 403).
//   router.post("/deposits", requireAuth, requireRole("ADMIN"), handler)
export function requireRole(role: Role) {
  // We return a middleware function, so the role can be chosen per route.
  return (req: Request, _res: Response, next: NextFunction) => {
    if (req.user?.role !== role) {
      throw new AppError(403, "FORBIDDEN", "You don't have permission to do this");
    }
    next();
  };
}
