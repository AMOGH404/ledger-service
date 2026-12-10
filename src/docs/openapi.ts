// OpenAPI = a standard description of every route: URL, input, output, errors.
// Swagger UI turns it into the interactive page at /docs ("Try it out" buttons).

const uuid = { type: "string", format: "uuid" } as const;
const amount = {
  type: "integer",
  minimum: 1,
  maximum: 1_000_000_000,
  description: "In paise (₹1 = 100). Example: 20000 = ₹200",
  example: 20000,
} as const;
const idempotencyKey = {
  type: "string",
  minLength: 8,
  maxLength: 100,
  description: "Make up a new one per operation. Re-sending the same key never moves money twice.",
  example: "my-first-transfer-001",
} as const;

const errorResponse = (description: string) => ({
  description,
  content: { "application/json": { schema: { $ref: "#/components/schemas/Error" } } },
});

const secured = [{ bearerAuth: [] }];

export const openApiSpec = {
  openapi: "3.1.0",
  info: {
    title: "Ledger Service API",
    version: "0.1.0",
    description:
      "Double-entry ledger with safe, idempotent money transfers.\n\n" +
      "**How to try it:** 1) `POST /auth/register` 2) `POST /auth/login` and copy the token " +
      "3) click **Authorize** (top right) and paste it 4) call any 🔒 route.\n\n" +
      "All amounts are in **paise** (₹1 = 100).",
  },
  tags: [
    { name: "Health" },
    { name: "Auth" },
    { name: "Accounts" },
    { name: "Transfers" },
    { name: "Admin", description: "Requires a user with role ADMIN" },
  ],
  components: {
    securitySchemes: {
      bearerAuth: { type: "http", scheme: "bearer", bearerFormat: "JWT" },
    },
    schemas: {
      Error: {
        type: "object",
        properties: {
          error: {
            type: "object",
            properties: {
              code: { type: "string", example: "INSUFFICIENT_FUNDS" },
              message: { type: "string", example: "Not enough money in your account" },
              details: { type: "object", description: "Only for VALIDATION_ERROR" },
            },
            required: ["code", "message"],
          },
        },
      },
      Credentials: {
        type: "object",
        required: ["email", "password"],
        properties: {
          email: { type: "string", format: "email", example: "asha@example.com" },
          password: { type: "string", minLength: 8, maxLength: 72, example: "password123" },
        },
      },
      User: {
        type: "object",
        properties: {
          id: uuid,
          email: { type: "string", format: "email" },
          createdAt: { type: "string", format: "date-time" },
        },
      },
      Account: {
        type: "object",
        properties: {
          id: uuid,
          currency: { type: "string", example: "INR" },
          status: { type: "string", enum: ["ACTIVE", "FROZEN", "CLOSED"] },
          createdAt: { type: "string", format: "date-time" },
          balance: { type: "integer", description: "In paise", example: 100000 },
        },
      },
      Transaction: {
        type: "object",
        properties: {
          id: uuid,
          idempotencyKey: { type: "string" },
          type: { type: "string", enum: ["DEPOSIT", "TRANSFER"] },
          fromAccountId: uuid,
          toAccountId: uuid,
          amount: { type: "integer", description: "In paise" },
          createdAt: { type: "string", format: "date-time" },
        },
      },
      TransactionResult: {
        type: "object",
        properties: {
          transaction: { $ref: "#/components/schemas/Transaction" },
          replayed: {
            type: "boolean",
            description: "true = this idempotency key was used before; nothing moved this time",
          },
        },
      },
    },
  },
  paths: {
    "/health": {
      get: {
        tags: ["Health"],
        summary: "Is the API (and its database) up?",
        responses: {
          "200": {
            description: "Up",
            content: { "application/json": { example: { ok: true, db: "up" } } },
          },
        },
      },
    },
    "/auth/register": {
      post: {
        tags: ["Auth"],
        summary: "Create a user",
        requestBody: {
          required: true,
          content: { "application/json": { schema: { $ref: "#/components/schemas/Credentials" } } },
        },
        responses: {
          "201": {
            description: "Created",
            content: {
              "application/json": {
                schema: {
                  type: "object",
                  properties: { user: { $ref: "#/components/schemas/User" } },
                },
              },
            },
          },
          "400": errorResponse("Invalid email or password"),
          "409": errorResponse("Email is already registered"),
          "429": errorResponse("Too many attempts"),
        },
      },
    },
    "/auth/login": {
      post: {
        tags: ["Auth"],
        summary: "Log in and get a token (valid 1 hour)",
        requestBody: {
          required: true,
          content: { "application/json": { schema: { $ref: "#/components/schemas/Credentials" } } },
        },
        responses: {
          "200": {
            description: "Logged in. Use the token with the Authorize button.",
            content: {
              "application/json": {
                schema: { type: "object", properties: { token: { type: "string" } } },
              },
            },
          },
          "401": errorResponse("Email or password is incorrect"),
          "429": errorResponse("Too many attempts"),
        },
      },
    },
    "/auth/me": {
      get: {
        tags: ["Auth"],
        summary: "Who am I?",
        security: secured,
        responses: {
          "200": { description: "The logged-in user (id, email, role)" },
          "401": errorResponse("Missing, invalid or expired token"),
        },
      },
    },
    "/accounts": {
      get: {
        tags: ["Accounts"],
        summary: "List my accounts with balances",
        security: secured,
        responses: {
          "200": {
            description: "My accounts",
            content: {
              "application/json": {
                schema: {
                  type: "object",
                  properties: {
                    accounts: { type: "array", items: { $ref: "#/components/schemas/Account" } },
                  },
                },
              },
            },
          },
          "401": errorResponse("Not logged in"),
        },
      },
      post: {
        tags: ["Accounts"],
        summary: "Open a new account",
        security: secured,
        requestBody: {
          content: {
            "application/json": {
              schema: {
                type: "object",
                properties: { currency: { type: "string", enum: ["INR"], default: "INR" } },
              },
              example: {},
            },
          },
        },
        responses: {
          "201": {
            description: "Opened (balance 0)",
            content: {
              "application/json": {
                schema: {
                  type: "object",
                  properties: { account: { $ref: "#/components/schemas/Account" } },
                },
              },
            },
          },
          "401": errorResponse("Not logged in"),
        },
      },
    },
    "/accounts/{id}": {
      get: {
        tags: ["Accounts"],
        summary: "One of my accounts, with its balance",
        security: secured,
        parameters: [{ name: "id", in: "path", required: true, schema: uuid }],
        responses: {
          "200": {
            description: "The account",
            content: {
              "application/json": {
                schema: {
                  type: "object",
                  properties: { account: { $ref: "#/components/schemas/Account" } },
                },
              },
            },
          },
          "400": errorResponse("Not a valid id"),
          "401": errorResponse("Not logged in"),
          "404": errorResponse("Not found, or not yours"),
        },
      },
    },
    "/transfers": {
      post: {
        tags: ["Transfers"],
        summary: "Send money from one of my accounts",
        security: secured,
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: {
                type: "object",
                required: ["fromAccountId", "toAccountId", "amount", "idempotencyKey"],
                properties: {
                  fromAccountId: { ...uuid, description: "Must be one of YOUR accounts" },
                  toAccountId: { ...uuid, description: "Any active account (not the same one)" },
                  amount,
                  idempotencyKey,
                },
              },
            },
          },
        },
        responses: {
          "201": {
            description: "Money moved",
            content: {
              "application/json": { schema: { $ref: "#/components/schemas/TransactionResult" } },
            },
          },
          "200": {
            description: "Same idempotency key as before: original result, nothing moved again",
            content: {
              "application/json": { schema: { $ref: "#/components/schemas/TransactionResult" } },
            },
          },
          "400": errorResponse("Invalid input (e.g. negative amount, same account)"),
          "401": errorResponse("Not logged in"),
          "404": errorResponse("Account not found, or the sending account isn't yours"),
          "409": errorResponse(
            "INSUFFICIENT_FUNDS, ACCOUNT_NOT_ACTIVE, CURRENCY_MISMATCH or IDEMPOTENCY_KEY_REUSED",
          ),
        },
      },
    },
    "/admin/deposits": {
      post: {
        tags: ["Admin"],
        summary: "Add money to any account (from the SYSTEM account)",
        security: secured,
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: {
                type: "object",
                required: ["accountId", "amount", "idempotencyKey"],
                properties: { accountId: uuid, amount, idempotencyKey },
              },
            },
          },
        },
        responses: {
          "201": {
            description: "Deposited",
            content: {
              "application/json": { schema: { $ref: "#/components/schemas/TransactionResult" } },
            },
          },
          "200": { description: "Same idempotency key as before: nothing deposited again" },
          "400": errorResponse("Invalid input"),
          "401": errorResponse("Not logged in"),
          "403": errorResponse("Not an admin"),
          "404": errorResponse("Account not found"),
          "409": errorResponse("ACCOUNT_NOT_ACTIVE or IDEMPOTENCY_KEY_REUSED"),
        },
      },
    },
  },
};
