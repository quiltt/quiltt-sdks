import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { defineConfig, devices } from '@playwright/test'

const rootDir = dirname(fileURLToPath(import.meta.url))

// `nuxt dev` reads .env as well as the shell, and the specs pick a flow from the same
// values, so load it here too. loadEnvFile keeps values already set, so the shell, and
// CI, still win.
try {
  process.loadEnvFile(join(rootDir, '.env'))
} catch {
  // No .env file; CI injects the vars directly.
}
const appPort = 3301

export default defineConfig({
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  workers: process.env.CI ? 1 : undefined,
  reporter: 'html',
  use: {
    trace: 'on-first-retry',
    baseURL: `http://localhost:${appPort}`,
  },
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
      },
    },
  ],
  webServer: {
    command: 'pnpm run dev',
    cwd: rootDir,
    url: `http://localhost:${appPort}`,
    reuseExistingServer: false,
    timeout: 120_000,
  },
})
