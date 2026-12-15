import { describe, expectTypeOf, it } from 'vitest'

import type { ConnectorSDKCallbackMetadata } from '@/api/browser'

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
