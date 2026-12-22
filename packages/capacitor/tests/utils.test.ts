import { describe, expect, it } from 'vitest'

import { normalizeUrlValue, resolveEncodedUrl } from '../src/utils'
import { COMPLETE_URLS, encodeTimes, UNRESOLVABLE_VALUES } from './fixtures/urls'

describe('resolveEncodedUrl', () => {
  it.each(Object.entries(COMPLETE_URLS))('returns a URL with %s unchanged', (_shape, url) => {
    expect(resolveEncodedUrl(url)).toBe(url)
  })

  it.each(
    [1, 2, 3].flatMap((layers) =>
      Object.entries(COMPLETE_URLS).map(([shape, url]) => [layers, shape, url] as const)
    )
  )('removes %i layer(s) of encoding from a URL with %s', (layers, _shape, url) => {
    expect(resolveEncodedUrl(encodeTimes(url, layers))).toBe(url)
  })

  it('stops at the decode limit', () => {
    const url = 'https://bank.example.com/login'

    expect(resolveEncodedUrl(encodeTimes(url, 4))).toBeNull()
    expect(resolveEncodedUrl(encodeTimes(url, 4), 4)).toBe(url)
    expect(resolveEncodedUrl(encodeURIComponent(url), 0)).toBeNull()
  })

  it('trims whitespace around the value and around a decoded layer', () => {
    expect(resolveEncodedUrl('  https://bank.example.com/login\n')).toBe(
      'https://bank.example.com/login'
    )
    expect(resolveEncodedUrl('%20https%3A%2F%2Fbank.example.com%2Flogin%20')).toBe(
      'https://bank.example.com/login'
    )
  })

  it.each(UNRESOLVABLE_VALUES)('returns null for %j', (value) => {
    expect(resolveEncodedUrl(value)).toBeNull()
  })
})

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
