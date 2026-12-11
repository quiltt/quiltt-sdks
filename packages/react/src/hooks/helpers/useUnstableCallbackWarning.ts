'use client'

import { useEffect, useRef } from 'react'

import { isDeepEqual } from '@/utils/isDeepEqual'

/**
 * Development aid for the Connector components: warns when the callbacks they
 * receive change identity after the first render.
 *
 * A Connector registers its callbacks when it is created, so a callback that
 * appears later never runs against the mounted Connector. In practice this
 * means the caller is passing inline functions where a stable reference (a
 * `useCallback`, or a handler defined outside the component) is needed.
 *
 * Kept as a hook because the comparison spans renders: it remembers the
 * previous set in a ref and reports the change from an effect, after commit.
 */
export const useUnstableCallbackWarning = (
  componentName: string,
  callbacks: Record<string, unknown>
) => {
  const previousCallbacksRef = useRef(callbacks)
  const hasRenderedRef = useRef(false)

  // Compared during render so the effect below knows which commits changed the
  // callbacks, rather than comparing inside the effect against a ref it just
  // overwrote.
  const callbacksChanged = !isDeepEqual(previousCallbacksRef.current, callbacks)

  // No dependency array: every commit records the callbacks it rendered, the
  // same way a caller's inline functions arrive on every commit.
  useEffect(() => {
    if (hasRenderedRef.current && callbacksChanged) {
      console.warn(
        `[Quiltt] ${componentName}: Callback functions changed after initial render. ` +
          'The mounted Connector keeps the callbacks it was created with, so the new ones will not run. ' +
          'Consider memoizing callback functions ' +
          'with useCallback to maintain stable references.'
      )
    }

    hasRenderedRef.current = true
    previousCallbacksRef.current = callbacks
  })
}
