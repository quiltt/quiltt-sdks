import { describe, expect, it } from 'vitest'

import { normalizeUrlValue } from '../src/utils'
import { COMPLETE_URLS, UNRESOLVABLE_VALUES } from './fixtures/urls'

describe('normalizeUrlValue', () => {
  it('returns the resolved URL', () => {
    expect(normalizeUrlValue(encodeURIComponent(COMPLETE_URLS['encoded UTF-8']))).toBe(
      COMPLETE_URLS['encoded UTF-8']
    )
  })

  it.each(UNRESOLVABLE_VALUES)('returns %j trimmed when it does not resolve', (value) => {
    expect(normalizeUrlValue(value)).toBe(value.trim())
  })
})
