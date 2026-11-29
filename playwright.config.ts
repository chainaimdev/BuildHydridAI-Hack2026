import { defineConfig, devices } from "@playwright/test";

/**
 * Browser network test (Design V3.1 §10): records every request the page makes
 * during a full search and fails on any image bytes.
 *
 * Builds and serves the app with the MOCK backend (forced here so the test is
 * deterministic and needs no Firebase project or Gemini Nano). The search path
 * under test — crop, wish, match, mandate — is the same code either way; with the
 * mock no AI request is made, and the test still proves the page itself never
 * sends the photo. Port 3100 so it does not clash with `npm run dev`.
 *
 * This file is the ONLY place that selects the mock backend. The app itself
 * defaults to firebase (src/lib/config.ts).
 */
const PORT = 3100;

export default defineConfig({
  testDir: "tests/e2e",
  timeout: 90_000,
  fullyParallel: false,
  workers: 1,
  reporter: [["list"]],
  use: {
    baseURL: `http://127.0.0.1:${PORT}`,
    trace: "retain-on-failure",
  },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  webServer: {
    command: `npx next build && npx next start -p ${PORT} -H 127.0.0.1`,
    url: `http://127.0.0.1:${PORT}`,
    timeout: 300_000,
    reuseExistingServer: false,
    env: { NEXT_PUBLIC_AI_BACKEND: "mock", NEXT_PUBLIC_DEMO_CONTROLS: "true" },
  },
});
