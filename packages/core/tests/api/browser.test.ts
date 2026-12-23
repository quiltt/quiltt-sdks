import { describe, expect, expectTypeOf, it } from 'vitest'

import { type ConnectorSDKCallbackMetadata, getConnectorSDKErrorMessage } from '@/api/browser'

describe('ConnectorSDKCallbackMetadata', () => {
  it('types the Institution fields the Connector sends on exit', () => {
    expectTypeOf<ConnectorSDKCallbackMetadata>()
      .toHaveProperty('institutionName')
      .toEqualTypeOf<string | undefined>()
    expectTypeOf<ConnectorSDKCallbackMetadata>()
      .toHaveProperty('institutionSearchTerm')
      .toEqualTypeOf<string | undefined>()
  })

  it('does not expose accountId', () => {
    expectTypeOf<ConnectorSDKCallbackMetadata>().not.toHaveProperty('accountId')
  })
})

describe('getConnectorSDKErrorMessage', () => {
  it.each([
    ['feature_not_enabled', 'The requested institution requires a feature that is not enabled.'],
    ['institution_unresolvable', 'The requested institution could not be found.'],
    ['session_unavailable', 'The session could not be verified.'],
    ['preflight_failed', 'The Connector could not be reached.'],
    ['asset_load_failed', 'A required Connector asset could not be loaded.'],
    ['webview_failed', 'The Connector could not be displayed.'],
    ['startup_timeout', 'The Connector did not finish loading.'],
  ])('maps %s to its message', (code, message) => {
    expect(getConnectorSDKErrorMessage(code)).toBe(message)
  })

  it.each(['future_code', 'constructor', 'toString', '__proto__'])(
    'falls back to the institution message for unknown code %s',
    (code) => {
      expect(getConnectorSDKErrorMessage(code)).toBe(
        'The Connector could not open the requested institution.'
      )
    }
  )
})
