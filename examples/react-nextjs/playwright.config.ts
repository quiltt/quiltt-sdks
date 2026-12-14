import { defineConfig, devices } from '@playwright/test'

// Load the env files `next dev` reads, highest precedence first, so test files have
// the same NEXT_PUBLIC_* vars as the app. Next.js 16.2+ runs the dev server in a more
// isolated context, so these are no longer inherited by the Playwright process.
// loadEnvFile keeps values already set, so the shell, and CI, still win.
for (const file of ['.env.development.local', '.env.local', '.env.development', '.env']) {
  try {
    process.loadEnvFile(file)
  } catch {
    // Missing files are fine; CI injects the vars directly.
  }
}

/**
 * See https://playwright.dev/docs/test-configuration.
 */
export default defineConfig({
  /* Run tests in files in parallel */
  fullyParallel: true,
  /* Fail the build on CI if you accidentally left test.only in the source code. */
  forbidOnly: !!process.env.CI,
  /* Retry on CI only */
  retries: process.env.CI ? 2 : 0,
  /* Opt out of parallel tests on CI. */
  workers: process.env.CI ? 1 : undefined,
  /* Reporter to use. See https://playwright.dev/docs/test-reporters */
  reporter: 'html',

  /* Shared settings for all the projects below. See https://playwright.dev/docs/api/class-testoptions. */
  use: {
    /* Collect trace when retrying the failed test. See https://playwright.dev/docs/trace-viewer */
    trace: 'on-first-retry',
  },

  /* Configure projects for E2E tests */
  projects: [
    {
      name: 'e2e-chromium',
      testDir: './e2e',
      testMatch: '**/*.spec.ts',
      use: {
        ...devices['Desktop Chrome'],
        // Use system Chrome with automation flags stripped to avoid Cloudflare bot detection
        // on the OAuth popup pages used by Mock bank. PLAYWRIGHT_CHANNEL=chromium switches to the
        // bundled Chromium where system Chrome cannot be installed.
        channel: process.env.PLAYWRIGHT_CHANNEL ?? 'chrome',
        launchOptions: {
          args: ['--disable-blink-features=AutomationControlled'],
          ignoreDefaultArgs: ['--enable-automation'],
        },
        baseURL: 'http://localhost:3000',
      },
    },
  ],

  /* Run your local dev server before starting the tests */
  webServer: {
    command: 'pnpm run dev',
    url: 'http://localhost:3000',
    reuseExistingServer: !process.env.CI,
    stdout: 'ignore',
    stderr: 'pipe',
  },
})
