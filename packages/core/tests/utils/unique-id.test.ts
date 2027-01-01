import { afterEach, describe, expect, it, vi } from 'vitest'

import { createUniqueId } from '@/utils/unique-id'

const createMany = (count: number) => new Set(Array.from({ length: count }, createUniqueId))

describe('createUniqueId', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
    vi.useRealTimers()
    vi.restoreAllMocks()
  })

  it('should return a UUID', () => {
    expect(createUniqueId()).toMatch(/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/)
  })

  it.each([
    ['crypto is missing', undefined],
    ['crypto.randomUUID is missing', {}],
  ])('should not repeat within one millisecond when %s', (_reason, crypto) => {
    vi.stubGlobal('crypto', crypto)
    vi.useFakeTimers()

    expect(createMany(10_000).size).toBe(10_000)
  })

  it('should not repeat when the time and random values repeat', () => {
    vi.stubGlobal('crypto', undefined)
    vi.useFakeTimers()
    vi.spyOn(Math, 'random').mockReturnValue(0.5)

    expect(createMany(10_000).size).toBe(10_000)
  })
})
