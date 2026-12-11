import { StrictMode } from 'react'

import { describe, expect, it, vi } from 'vitest'
import { renderHook } from '@testing-library/react'

import { useMountEffect } from '@/hooks/helpers/useMountEffect'

describe('useMountEffect', () => {
  it('runs the effect once after mounting', () => {
    const effect = vi.fn()

    const { rerender } = renderHook(() => useMountEffect(effect))
    rerender()
    rerender()

    expect(effect).toHaveBeenCalledTimes(1)
  })

  it('runs cleanup when the component unmounts', () => {
    const cleanup = vi.fn()
    const effect = vi.fn(() => cleanup)

    const { unmount } = renderHook(() => useMountEffect(effect))

    expect(cleanup).not.toHaveBeenCalled()

    unmount()

    expect(cleanup).toHaveBeenCalledTimes(1)
  })

  it('runs setup and cleanup twice under StrictMode', () => {
    const cleanup = vi.fn()
    const effect = vi.fn(() => cleanup)

    renderHook(() => useMountEffect(effect), { wrapper: StrictMode })

    expect(effect).toHaveBeenCalledTimes(2)
    expect(cleanup).toHaveBeenCalledTimes(1)
  })
})
