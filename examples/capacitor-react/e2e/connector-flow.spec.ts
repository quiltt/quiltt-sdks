import { expect, test } from '@playwright/test'

// The Capacitor React SDK renders the inline connector with title="Quiltt Connector"
const iframeSelector = 'iframe[title="Quiltt Connector"]'

test.describe('Connector: Full Bank Connection', () => {
  // With a real session token the Connector skips the email and passcode steps this
  // flow drives; e2e/session-token.spec.ts covers that path.
  test.skip(
    !!process.env.VITE_QUILTT_AUTH_TOKEN &&
      process.env.VITE_QUILTT_AUTH_TOKEN !== 'test-auth-token',
    'Signs in by email, so it runs without a session token'
  )

  test('should complete a Mock bank connection end-to-end', async ({ page, context }) => {
    test.setTimeout(90000)

    await page.goto('/')
    await expect(page.locator(iframeSelector)).toBeVisible({ timeout: 15000 })

    const frame = page.frameLocator(iframeSelector)

    // --- Authenticate: email ---
    await expect(frame.getByText("What's your email?")).toBeVisible({ timeout: 15000 })
    const emailInput = frame.locator('input[type="email"]')
    await emailInput.fill('technology@quiltt.io')
    await emailInput.press('Enter')

    // --- Authenticate: OTP (sandbox always accepts 000000) ---
    await expect(frame.getByText('Enter your passcode')).toBeVisible({ timeout: 10000 })
    const otpInput = frame.getByRole('textbox')
    await otpInput.fill('000000')
    await otpInput.press('Enter')

    // --- Mock bank selection ---
    // The connector confirms the profile and, unless it is already scoped to an institution,
    // asks for the institution and login before showing the Mock bank login screen.
    const bankHeading = frame.getByRole('heading', { name: 'Log in at Mock Bank' })
    const letsGo = frame.getByRole('button', { name: /Let.s Go/i })

    await expect(letsGo.or(bankHeading).first()).toBeVisible({ timeout: 15000 })
    if (await letsGo.isVisible()) {
      await letsGo.click()
      await frame.getByText('Mock Test Bank', { exact: true }).first().click({ timeout: 15000 })
      await frame.locator('button', { hasText: /^Mock Test Bank$/ }).click({ timeout: 15000 })
    }

    await expect(bankHeading).toBeVisible({ timeout: 15000 })

    // Clicking "Continue to login" opens an OAuth popup window
    const [popup] = await Promise.all([
      context.waitForEvent('page'),
      frame.getByRole('button', { name: 'Continue to login' }).click(),
    ])

    // The Mock bank OAuth popup shows an Authorize button; click it to approve the connection
    await popup.waitForLoadState('load').catch(() => {})
    const authorizeBtn = popup.getByRole('button', { name: 'Authorize' })
    await expect(authorizeBtn).toBeVisible({ timeout: 20000 })

    // Register the close listener before clicking: the popup can close before a
    // later waitForEvent would start listening.
    await Promise.all([popup.waitForEvent('close', { timeout: 30000 }), authorizeBtn.click()])

    // The popup has closed after the callback; assert the inline connector reports success.
    await expect(page.getByText(/Inline ExitSuccess:/)).toBeVisible({ timeout: 30000 })
  })
})
