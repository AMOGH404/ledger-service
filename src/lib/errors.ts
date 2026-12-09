// An error we throw on purpose, with the HTTP status the client should get.
// Example: throw new AppError(409, "EMAIL_TAKEN", "Email is already registered")
export class AppError extends Error {
  constructor(
    public readonly status: number,
    public readonly code: string,
    message: string,
  ) {
    super(message);
  }
}

// PostgreSQL error code 23505 = "unique_violation" (e.g. duplicate email).
// Drizzle wraps database errors, so the code can be on the error or on its `cause`.
export function isUniqueViolation(err: unknown): boolean {
  const code = (e: unknown) =>
    typeof e === "object" && e !== null && "code" in e ? e.code : undefined;
  const cause = typeof err === "object" && err !== null && "cause" in err ? err.cause : undefined;
  return code(err) === "23505" || code(cause) === "23505";
}
