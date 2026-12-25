import { readdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { defineConfig } from "@playwright/test";

export const DATABASE_URL = "postgresql://korbfrisch@127.0.0.1:5433/korbfrisch_e2e_test";

export const EMAIL_PORT = 8101;

// Only for these tests. The hash is made with the weakest settings to keep logins fast.
export const ADMIN_PASSWORD = "browser test password";
const ADMIN_PASSWORD_HASH =
  "$argon2id$v=19$m=8,t=1,p=1$IGer26DwsBC7Gq1DomuF5A$+G6lxMpv5Btrcp+4o+ykBWrjl7E80V4DUlI4dsMts+A";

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
  // The API limits orders per visitor, so every file is a visitor of its own.
  projects: readdirSync(join(__dirname, "e2e"))
    .filter((file) => file.endsWith(".spec.ts"))
    .sort()
    .map((file, index) => ({
      name: file.replace(".spec.ts", ""),
      testMatch: file,
      use: { extraHTTPHeaders: { "x-real-ip": `192.0.2.${index + 1}` } },
    })),
  webServer: [
    {
      command:
        "uv run alembic downgrade base && uv run alembic upgrade head && uv run python -m app.seed && uv run uvicorn app.main:app --port 8100",
      cwd: "../api",
      url: "http://127.0.0.1:8100/api/health",
      reuseExistingServer,
      env: {
        DATABASE_URL,
        WHATSAPP_NUMBER: "4915100000000",
        ADMIN_PASSWORD_HASH,
        COOKIE_SECURE: "false",
        PHOTO_BUCKET: "",
        SEND_ALERTS: "false",
        TELEGRAM_BOT_TOKEN: "",
        TELEGRAM_CHAT_ID: "",
        SHOP_URL: "http://localhost:3100",
        SHOP_EMAIL_KEY: "test",
        SHOP_EMAIL_FROM: "shop@example.com",
        // Answered by account.spec.ts, so no test ever sends a real email.
        SHOP_EMAIL_URL: `http://127.0.0.1:${EMAIL_PORT}`,
        SHOP_ALERT_EMAIL: "",
        UPLOAD_DIR: join(tmpdir(), "korbfrisch-e2e-uploads"),
      },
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
