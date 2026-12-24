import { defineConfig } from "@playwright/test";

export const DATABASE_URL = "postgresql://korbfrisch@127.0.0.1:5433/korbfrisch_e2e_test";

// Set E2E_REUSE=1 to use servers that are already running, for quick repeats.
const reuseExistingServer = !!process.env.E2E_REUSE;

export default defineConfig({
  testDir: "e2e",
  // The tests change shared prices and delivery days, so they run one after another.
  workers: 1,
  timeout: 20_000,
  expect: { timeout: 7_000 },
  forbidOnly: !!process.env.CI,
  use: {
    baseURL: "http://localhost:3100",
    viewport: { width: 360, height: 740 },
    hasTouch: true,
    trace: "retain-on-failure",
  },
  webServer: [
    {
      command:
        "uv run alembic downgrade base && uv run alembic upgrade head && uv run python -m app.seed && uv run uvicorn app.main:app --port 8100",
      cwd: "../api",
      url: "http://127.0.0.1:8100/api/health",
      reuseExistingServer,
      env: { DATABASE_URL, WHATSAPP_NUMBER: "4915100000000", DEMO_MODE: "true" },
    },
    {
      command: "pnpm build && pnpm start -p 3100",
      url: "http://localhost:3100/icon.svg",
      reuseExistingServer,
      env: { API_URL: "http://127.0.0.1:8100" },
      timeout: 120_000,
    },
  ],
});
