import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { Timeoutable } from '@/timing'

describe('Timeoutable', () => {
  let timeoutable: Timeoutable
  let timeoutId: NodeJS.Timeout | undefined

  beforeEach(() => {
    timeoutable = new Timeoutable()
    vi.useFakeTimers()
  })

  afterEach(() => {
    if (timeoutId) {
      clearTimeout(timeoutId)
    }
    vi.restoreAllMocks()
    vi.useRealTimers()
  })

  it('notifies the observer after the specified delay', () => {
    const observer = vi.fn()
    const delay = 1000 // 1 second

    timeoutable.set(observer, delay)

    expect(observer).not.toHaveBeenCalled()

    // Simulate the passage of time
    vi.advanceTimersByTime(delay)

    expect(observer).toHaveBeenCalledTimes(1)
    expect(observer).toHaveBeenCalledWith(undefined)
  })

  it('does not notify cleared observers', () => {
    const observer = vi.fn()
    const delay = 1000 // 1 second

    timeoutable.set(observer, delay)
    timeoutable.clear(observer)

    vi.advanceTimersByTime(delay)

    expect(observer).not.toHaveBeenCalled()
  })

  it('clears only the callback it names', () => {
    const observer = vi.fn()
    const other = vi.fn()

    timeoutable.set(observer, 1000)
    timeoutable.set(other, 1000)
    timeoutable.clear(observer)

    vi.advanceTimersByTime(1000)

    expect(observer).not.toHaveBeenCalled()
    expect(other).toHaveBeenCalledTimes(1)
  })

  it('keeps a timer per observer so one registration cannot cancel another', () => {
    const first = vi.fn()
    const second = vi.fn()

    timeoutable.set(first, 1000)
    vi.advanceTimersByTime(500)

    timeoutable.set(second, 500)
    vi.advanceTimersByTime(500)

    expect(first).toHaveBeenCalledTimes(1)
    expect(second).toHaveBeenCalledTimes(1)
  })

  it('replaces only the timer of the observer set again', () => {
    const observer = vi.fn()
    const other = vi.fn()

    timeoutable.set(observer, 800)
    timeoutable.set(other, 300)
    timeoutable.set(observer, 400)

    vi.advanceTimersByTime(400)

    expect(observer).toHaveBeenCalledTimes(1)
    expect(other).toHaveBeenCalledTimes(1)

    vi.advanceTimersByTime(400)

    // The observer's first timer was replaced rather than kept, so nothing fires again.
    expect(observer).toHaveBeenCalledTimes(1)
    expect(other).toHaveBeenCalledTimes(1)
  })

  it('does not run a callback for a delay that is not finite', () => {
    const observer = vi.fn()

    timeoutable.set(observer, Number.NaN)

    vi.advanceTimersByTime(1000)

    expect(observer).not.toHaveBeenCalled()
  })
})
