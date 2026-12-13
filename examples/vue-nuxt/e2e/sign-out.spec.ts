import { expect, test } from '@playwright/test'

const connectorId = process.env.NUXT_PUBLIC_CONNECTOR_ID ?? '1h6bz4vo9z'
const iframeSelector = `iframe#quiltt--frame[data-quiltt-connector-id="${connectorId}"]`

// CI issues a real session token for the @session specs. Without one the app has no
// session to end.
const sessionToken = process.env.NUXT_PUBLIC_QUILTT_AUTH_TOKEN
const hasSessionToken = !!sessionToken && sessionToken !== 'test-auth-token'

test.describe('Connector: sign-out', { tag: '@session' }, () => {
  test.skip(!hasSessionToken, 'Needs a real session token in NUXT_PUBLIC_QUILTT_AUTH_TOKEN')

  test('signs the Connector out when the app ends the session', async ({ page }) => {
    await page.goto('/')

    // The container Connector renders inline as soon as the SDK loads.
    const frame = page.frameLocator(iframeSelector)
    await expect(
      frame.getByText("You're in!").or(frame.getByRole('heading', { name: /Log in at/ }))
    ).toBeVisible({ timeout: 15000 })

    await page.getByRole('button', { name: 'Sign out' }).click()

    await expect(frame.getByText("What's your email?")).toBeVisible({ timeout: 15000 })
  })
})
