import { z } from "zod";

// What a valid register/login request body must look like.
export const CredentialsSchema = z.object({
  // trim + lowercase so " Asha@Mail.com " and "asha@mail.com" are the same user.
  email: z.string().trim().toLowerCase().pipe(z.email()),
  // bcrypt only looks at the first 72 bytes of a password, so we cap it there.
  password: z.string().min(8).max(72),
});

// TypeScript type created FROM the schema, so the two can never disagree.
export type Credentials = z.infer<typeof CredentialsSchema>;
