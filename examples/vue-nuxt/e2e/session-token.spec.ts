import { expect, test } from '@playwright/test'

const connectorId = process.env.NUXT_PUBLIC_CONNECTOR_ID ?? '1h6bz4vo9z'
const iframeSelector = `iframe#quiltt--frame[data-quiltt-connector-id="${connectorId}"]`

// CI issues a real session token for this spec only. Without one the app falls back to
// an invalid placeholder and the Connector asks the user to sign in instead.
const sessionToken = process.env.NUXT_PUBLIC_QUILTT_AUTH_TOKEN
const hasSessionToken = !!sessionToken && sessionToken !== 'test-auth-token'

test.describe('Connector: session token', { tag: '@session' }, () => {
  test.skip(!hasSessionToken, 'Needs a real session token in NUXT_PUBLIC_QUILTT_AUTH_TOKEN')

  test('skips sign-in when the app has a session token', async ({ page }) => {
    await page.goto('/')

    // The container Connector renders inline as soon as the SDK loads.
    const iframe = page.locator(iframeSelector)
    await expect(iframe).toBeVisible({ timeout: 15000 })

    const src = (await iframe.getAttribute('src')) ?? ''
    expect(src).not.toContain(sessionToken)

    // Signed in, the Connector opens at enrollment, or at Connect for a complete profile.
    const frame = page.frameLocator(iframeSelector)
    await expect(
      frame.getByText("You're in!").or(frame.getByRole('heading', { name: /Log in at/ }))
    ).toBeVisible({ timeout: 15000 })
    await expect(frame.getByText("What's your email?")).toHaveCount(0)
  })
})
