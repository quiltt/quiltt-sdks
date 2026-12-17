import { describe, expect, it } from 'vitest'

import { getConnectorSDKErrorMessage } from '@/api/browser'

describe('getConnectorSDKErrorMessage', () => {
  it.each([
    ['feature_not_enabled', 'The requested institution requires a feature that is not enabled.'],
    ['institution_unresolvable', 'The requested institution could not be found.'],
    ['preflight_failed', 'The Connector could not be reached.'],
    ['asset_load_failed', 'A required Connector asset could not be loaded.'],
    ['webview_failed', 'The Connector could not be displayed.'],
    ['startup_timeout', 'The Connector did not finish loading.'],
  ])('maps %s to its message', (code, message) => {
    expect(getConnectorSDKErrorMessage(code)).toBe(message)
  })

  it('falls back to the institution message for unknown codes', () => {
    expect(getConnectorSDKErrorMessage('future_code')).toBe(
      'The Connector could not open the requested institution.'
    )
  })
})
