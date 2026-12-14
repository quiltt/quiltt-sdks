'use client'

import type { EffectCallback } from 'react'
import { useEffect } from 'react'

/**
 * Runs `effect` once, when the component mounts, and runs its cleanup when the
 * component unmounts.
 *
 * Use it for one-time external system setup — a DOM integration, a third-party
 * widget, or a subscription that must outlive renders. The lifetime is stated
 * in the name, so an accidental re-run cannot hide behind a dependency array
 * that silently changed. The effect must return cleanup: StrictMode remounts in
 * development, so setup and cleanup each run twice there.
 *
 * @see https://react.dev/learn/you-might-not-need-an-effect
 */
export const useMountEffect = (effect: EffectCallback) => {
  // biome-ignore lint/correctness/useExhaustiveDependencies: mount-only by design
  useEffect(effect, [])
}
