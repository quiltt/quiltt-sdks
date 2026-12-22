import { describe, expect, it } from 'vitest'

import { hasUrlScheme, resolveEncodedUrl } from '@/utils/url'

import { COMPLETE_URLS, encodeTimes, UNRESOLVABLE_VALUES } from '../fixtures/urls'

describe('hasUrlScheme', () => {
  it.each(['https://bank.example.com', 'myapp://oauth/callback', 'tel:+15551234567'])(
    'is true for %s',
    (value) => {
      expect(hasUrlScheme(value)).toBe(true)
    }
  )

  it.each(['https%3A%2F%2Fbank.example.com', '//bank.example.com', '1app://x', ''])(
    'is false for %j',
    (value) => {
      expect(hasUrlScheme(value)).toBe(false)
    }
  )
})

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

  it('keeps a nested query parameter inside its redirect_uri', () => {
    const url = COMPLETE_URLS['a nested redirect_uri with its own query']
    const resolved = new URL(resolveEncodedUrl(encodeURIComponent(url)) as string)

    expect(resolved.searchParams.has('step')).toBe(false)
    expect(resolved.searchParams.get('redirect_uri')).toBe(
      'https://aggregator.example.com/oauth/callback?step=consent&member=MBR-1'
    )
    expect(resolved.searchParams.get('state')).toBe('a+b==')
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
