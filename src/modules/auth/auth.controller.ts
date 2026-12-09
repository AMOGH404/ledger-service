import type { Request, Response } from "express";
import { CredentialsSchema } from "./auth.schema.js";
import * as authService from "./auth.service.js";

// Controllers only deal with HTTP: read the request, call the service, send the response.
// If parse() fails it throws a ZodError, which errorHandler turns into a 400.

export async function register(req: Request, res: Response) {
  const input = CredentialsSchema.parse(req.body);
  const user = await authService.register(input);
  res.status(201).json({ user }); // 201 Created
}

export async function login(req: Request, res: Response) {
  const input = CredentialsSchema.parse(req.body);
  const result = await authService.login(input);
  res.json(result); // 200 OK
}

export function me(req: Request, res: Response) {
  // req.user was filled in by the requireAuth middleware.
  res.json({ user: req.user });
}
