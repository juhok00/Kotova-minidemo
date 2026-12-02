import { defineConfig, devices } from '@playwright/test';

// Smoke test of the evaluator's click path. Runs against a server that is already running:
// local `npm run dev` by default, or the deployed site with E2E_BASE_URL. When the demo has an
// access code, pass it as E2E_ACCESS_CODE (never commit it).
export default defineConfig({
  testDir: 'tests/e2e',
  fullyParallel: false,
  workers: 1,
  retries: 0,
  timeout: 60_000,
  reporter: 'list',
  use: {
    baseURL: process.env.E2E_BASE_URL ?? 'http://localhost:3000',
    locale: 'fi-FI',
    timezoneId: 'Europe/Helsinki',
    trace: 'retain-on-failure',
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
});
