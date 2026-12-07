import { randomInt, randomUUID } from "node:crypto";
import { defineConfig, devices } from "@playwright/test";

const port = process.env.IBSO_E2E_PORT ?? "4194";
const baseURL = `http://127.0.0.1:${port}`;
const startPin =
  process.env.IBSO_E2E_START_PIN ??
  randomInt(10000).toString().padStart(4, "0");
process.env.IBSO_E2E_START_PIN = startPin;
process.env.IBSO_E2E_BROWSER_PASSWORD ??= randomUUID();
process.env.IBSO_E2E_PERSONAL_PIN ??= ((Number(startPin) + 1) % 10000)
  .toString()
  .padStart(4, "0");

export default defineConfig({
  testDir: "./e2e",
  workers: 1,
  outputDir: process.env.IBSO_E2E_OUTPUT,
  use: { baseURL },
  projects: [
    {
      name: "Desktop",
      use: { ...devices["Desktop Chrome"], colorScheme: "dark" },
    },
    {
      name: "Handy",
      use: {
        ...devices["Pixel 7"],
        colorScheme: "light",
        reducedMotion: "reduce",
      },
    },
  ],
  webServer: {
    command: "node --conditions=development apps/server/test/auth-e2e.mts",
    env: { PORT: port, IBSO_E2E_START_PIN: startPin },
    url: `${baseURL}/healthz`,
    gracefulShutdown: { signal: "SIGTERM", timeout: 5000 },
  },
});
