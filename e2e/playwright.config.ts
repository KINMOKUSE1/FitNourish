import { defineConfig } from "@playwright/test";
export default defineConfig({
  forbidOnly: Boolean(process.env.CI),
  testDir: ".",
  testMatch: "*.spec.ts",
  workers: 1,
  retries: 0,
  timeout: 30_000,
  expect: { timeout: 15_000 },
  reporter: [
    ["list"],
    ["html", { open: "never" }],
    [
      "json",
      {
        outputFile: process.env.E2E_JSON_REPORT ?? "test-results/results.json",
      },
    ],
  ],
  use: {
    baseURL: process.env.E2E_BASE_URL ?? "http://127.0.0.1:5173",
    channel: process.env.E2E_CHANNEL ?? "chrome",
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
  },
  webServer: process.env.CI
    ? [
        {
          command:
            "uv run --directory ../backend uvicorn app.main:app --host 127.0.0.1 --port 8000 --no-access-log",
          url: "http://127.0.0.1:8000/openapi.json",
          timeout: 60_000,
          reuseExistingServer: false,
          stdout: "pipe",
          stderr: "pipe",
        },
        {
          command:
            "pnpm --dir ../frontend exec vite preview --host 127.0.0.1 --port 5173 --strictPort",
          url: "http://127.0.0.1:5173/login",
          timeout: 60_000,
          reuseExistingServer: false,
          stdout: "pipe",
          stderr: "pipe",
        },
      ]
    : undefined,
});
