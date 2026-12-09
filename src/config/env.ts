import { z } from "zod";

const EnvSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  PORT: z.coerce.number().int().positive().default(3000),
  DATABASE_URL: z.string().url(),
  // Used to sign login tokens. Anyone who knows it can fake a login, so keep it long and secret.
  JWT_SECRET: z.string().min(32),
  // How long a login token stays valid (3600 seconds = 1 hour).
  JWT_EXPIRES_IN_SECONDS: z.coerce.number().int().positive().default(3600),
});

const parsed = EnvSchema.safeParse(process.env);

if (!parsed.success) {
  console.error("Invalid environment variables:", z.treeifyError(parsed.error));
  process.exit(1);
}

export const env = parsed.data;
