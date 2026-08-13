import { defineConfig, devices } from '@playwright/test';

const PORT = 8081;

/**
 * Set PLAYWRIGHT_BASE_URL to run the suite against an already-deployed site
 * instead of a locally booted dev server — that is how the nightly workflow
 * tests production. When it is set, `webServer` is omitted entirely: booting a
 * local server and then testing a remote one would be silently misleading.
 */
const EXTERNAL_BASE_URL = process.env.PLAYWRIGHT_BASE_URL;
const baseURL = EXTERNAL_BASE_URL ?? `http://localhost:${PORT}`;

export default defineConfig({
  testDir: './e2e',
  fullyParallel: false,
  workers: 1,
  retries: process.env.CI ? 1 : 0,
  forbidOnly: !!process.env.CI,
  reporter: process.env.CI
    ? [['github'], ['html', { open: 'never', outputFolder: 'playwright-report' }]]
    : [['list'], ['html', { open: 'never', outputFolder: 'playwright-report' }]],
  use: {
    baseURL,
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  projects: [
    { name: 'chromium', use: { ...devices['Desktop Chrome'] } },
  ],

  // Boot the Expo web build for the suite. The specs intercept every network
  // call they care about, so placeholder Supabase credentials are enough to get
  // the app to mount — the real values are never needed (and must never be
  // required) to run tests. Skipped entirely when testing a deployed URL.
  webServer: EXTERNAL_BASE_URL
    ? undefined
    : {
        command: `npx expo start --web --port ${PORT}`,
        url: `http://localhost:${PORT}`,
        reuseExistingServer: !process.env.CI,
        timeout: 180_000,
        stdout: 'ignore',
        stderr: 'pipe',
        env: {
          EXPO_PUBLIC_SUPABASE_URL:
            process.env.EXPO_PUBLIC_SUPABASE_URL ?? 'http://localhost:54321',
          EXPO_PUBLIC_SUPABASE_ANON_KEY:
            process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY ?? 'test-anon-key',
        },
      },
});
