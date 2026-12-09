import { z } from "zod";

// For now we only support Indian Rupees. Adding a currency later = adding it here.
export const CreateAccountSchema = z.object({
  currency: z.enum(["INR"]).default("INR"),
});

// URL parameter, e.g. GET /accounts/<id>/balance. Must be a valid UUID.
export const AccountIdParamsSchema = z.object({
  id: z.uuid(),
});
