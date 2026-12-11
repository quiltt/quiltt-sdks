'use client'

import type { EffectCallback } from 'react'
import { useEffect } from 'react'

/**
 * Runs `effect` and its cleanup once per mount. StrictMode remounts in
 * development, so both run twice there; the effect must return cleanup.
 *
 * @see https://react.dev/learn/you-might-not-need-an-effect
 */
export const useMountEffect = (effect: EffectCallback) => {
  // biome-ignore lint/correctness/useExhaustiveDependencies: mount-only by design
  useEffect(effect, [])
}
