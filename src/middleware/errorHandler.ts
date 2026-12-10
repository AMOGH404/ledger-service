import type { ErrorRequestHandler } from "express";
import { ZodError, z } from "zod";
import { AppError } from "../lib/errors.js";

// Express calls this whenever a route throws. Every error leaves the API in ONE shape:
//   { "error": { "code": "...", "message": "..." } }
export const errorHandler: ErrorRequestHandler = (err, req, res, _next) => {
  // Bad input (failed Zod validation) → 400 Bad Request, with details per field.
  if (err instanceof ZodError) {
    res.status(400).json({
      error: { code: "VALIDATION_ERROR", message: "Invalid input", details: z.flattenError(err) },
    });
    return;
  }

  // Errors we threw on purpose → their own status and code.
  if (err instanceof AppError) {
    res.status(err.status).json({ error: { code: err.code, message: err.message } });
    return;
  }

  // Anything else is a bug. Log it (with this request's id) for us, but never show
  // internals to the client.
  req.log.error({ err }, "unhandled error");
  res.status(500).json({ error: { code: "INTERNAL_ERROR", message: "Something went wrong" } });
};
