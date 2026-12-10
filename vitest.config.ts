import { defineConfig } from "vitest/config";
import { TEST_DATABASE_URL } from "./tests/test-db-url.js";

export default defineConfig({
  test: {
    include: ["tests/**/*.test.ts"],
    globalSetup: ["./tests/global-setup.ts"],
    // Settings the app reads through src/config/env.ts, for test runs only.
    env: {
      NODE_ENV: "test",
      DATABASE_URL: TEST_DATABASE_URL,
      JWT_SECRET: "test-only-secret-that-is-at-least-32-characters",
      JWT_EXPIRES_IN_SECONDS: "3600",
      // Tests sign up many users from one IP, so the limit is raised (rate-limit.test.ts checks it).
      AUTH_RATE_LIMIT_MAX: "1000",
    },
    // All test files share one database, so run them one file at a time.
    fileParallelism: false,
    testTimeout: 30_000,
    hookTimeout: 30_000,
  },
});
