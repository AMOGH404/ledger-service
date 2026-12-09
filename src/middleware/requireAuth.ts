import type { NextFunction, Request, Response } from "express";
import jwt from "jsonwebtoken";
import { env } from "../config/env.js";
import { AppError } from "../lib/errors.js";

export type Role = "USER" | "ADMIN";
export type AuthUser = { id: string; email: string; role: Role };

// Teach TypeScript that a request can carry the logged-in user.
// (Express keeps its Request type in this internal module, so we add the field there.)
declare module "express-serve-static-core" {
  interface Request {
    user?: AuthUser;
  }
}

// Runs before protected routes. Expects the header:  Authorization: Bearer <token>
export function requireAuth(req: Request, _res: Response, next: NextFunction) {
  const header = req.headers.authorization;
  if (!header?.startsWith("Bearer ")) {
    throw new AppError(401, "UNAUTHENTICATED", "Missing login token");
  }

  try {
    const token = header.slice("Bearer ".length);
    // verify() checks the signature AND the expiry. Fixing the algorithm blocks
    // tricks where an attacker swaps it for a weaker one.
    const payload = jwt.verify(token, env.JWT_SECRET, { algorithms: ["HS256"] });
    if (
      typeof payload === "string" ||
      !payload.sub ||
      typeof payload.email !== "string" ||
      (payload.role !== "USER" && payload.role !== "ADMIN")
    ) {
      throw new Error("Unexpected token payload");
    }
    req.user = { id: payload.sub, email: payload.email, role: payload.role };
    next(); // let the request continue to the route
  } catch {
    throw new AppError(401, "UNAUTHENTICATED", "Invalid or expired login token");
  }
}
