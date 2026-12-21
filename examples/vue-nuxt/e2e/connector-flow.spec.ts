import { expect, type Page, test } from '@playwright/test'

const connectorId = process.env.NUXT_PUBLIC_CONNECTOR_ID ?? '1h6bz4vo9z'
const iframeSelector = `iframe#quiltt--frame[data-quiltt-connector-id="${connectorId}"]`
const modalWrapperSelector = '.quiltt--frame-modal-wrapper'
const modalIframeSelector = `${modalWrapperSelector} ${iframeSelector}`

const dismissOpenConnectorModal = async (page: Page) => {
  const modalWrapper = page.locator(modalWrapperSelector)

  if ((await modalWrapper.count()) === 0) {
    return
  }

  await page.keyboard.press('Escape')
  await expect(modalWrapper).toHaveCount(0, { timeout: 5_000 })
}

test.describe('Connector Flow', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/')

    await expect(page.getByRole('button', { name: 'Launch with HTML' })).toBeVisible()
    await dismissOpenConnectorModal(page)
  })

  test('should launch connector with HTML launcher', async ({ page }) => {
    const button = page.getByRole('button', { name: 'Launch with HTML' })
    await button.click()

    await expect(page.locator(iframeSelector)).toBeVisible()
  })

  test('should launch connector with JavaScript launcher', async ({ page }) => {
    await dismissOpenConnectorModal(page)

    const button = page.getByRole('button', { name: 'Launch with Javascript' })
    await button.click()

    await expect(page.locator(iframeSelector)).toBeVisible()
  })

  test('should launch connector with QuilttButton component', async ({ page }) => {
    await dismissOpenConnectorModal(page)

    const button = page.getByRole('button', { name: 'Launch with Component' })
    await button.click()

    await expect(page.locator(iframeSelector)).toBeVisible()
  })

  test('should pass quiltt-theme-mode attribute on themed button', async ({ page }) => {
    const button = page.getByRole('button', { name: 'Launch with Component' })
    await expect(button).toBeVisible()
    await expect(button).toHaveAttribute('quiltt-theme-mode', 'dark')
  })

  test('should launch connector with custom button component', async ({ page }) => {
    await dismissOpenConnectorModal(page)

    const button = page.getByRole('button', { name: 'Launch with Custom Component' })
    await button.click()

    await expect(page.locator(iframeSelector)).toBeVisible()
  })

  test('should display connector in container components', async ({ page }) => {
    await expect(page.locator('.container-frame.quiltt-container')).toHaveCount(2)

    const containerIframes = page.locator(iframeSelector)
    await expect(containerIframes).toHaveCount(1, { timeout: 10000 })
    await expect(containerIframes).toBeVisible({ timeout: 10000 })
  })

  test('should allow only one modal connector at a time', async ({ page }) => {
    const htmlButton = page.getByRole('button', { name: 'Launch with HTML' })
    await htmlButton.click({ force: true })

    await expect(page.locator(iframeSelector)).toBeVisible()

    const jsButton = page.getByRole('button', { name: 'Launch with Javascript' })
    await jsButton.click({ force: true })

    await expect(page.locator(iframeSelector)).toHaveCount(1)
  })
})

test.describe('Connector: Full Bank Connection', () => {
  // With a real session token the Connector skips the email and passcode steps this
  // flow drives; e2e/session-token.spec.ts covers that path.
  test.skip(
    !!process.env.NUXT_PUBLIC_QUILTT_AUTH_TOKEN &&
      process.env.NUXT_PUBLIC_QUILTT_AUTH_TOKEN !== 'test-auth-token',
    'Signs in by email, so it runs without a session token'
  )

  test('should complete a Mock bank connection end-to-end', async ({ page, context }) => {
    test.setTimeout(90000)

    await page.goto('/')
    await expect(page.getByRole('button', { name: 'Launch with HTML' })).toBeVisible()

    await page.getByRole('button', { name: 'Launch with Custom Component' }).click()

    // Some environments render the connector without the modal wrapper class.
    // Prefer asserting modal visibility when present, but always gate on the iframe itself.
    const modalWrapper = page.locator(modalWrapperSelector)
    if ((await modalWrapper.count()) > 0) {
      await expect(modalWrapper).toBeVisible({ timeout: 10000 })
    }

    const activeIframeSelector =
      (await page.locator(modalIframeSelector).count()) > 0 ? modalIframeSelector : iframeSelector

    await expect(page.locator(activeIframeSelector).first()).toBeVisible({ timeout: 10000 })

    const frame = page.frameLocator(activeIframeSelector).first()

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

    // The popup has closed after the callback; confirm the modal dismissed.
    await expect(page.locator(modalWrapperSelector)).toHaveCount(0, { timeout: 30000 })
  })
})
