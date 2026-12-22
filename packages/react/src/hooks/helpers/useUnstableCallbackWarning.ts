'use client'

import { useEffect, useRef } from 'react'

import { isDeepEqual } from '@/utils/isDeepEqual'

/**
 * Development aid for the Connector components: warns when the callbacks they
 * receive change identity after the first render.
 *
 * A Connector registers its callbacks when it is created. The registered
 * wrappers read the latest callback from a ref, so *replacing* a callback that
 * was registered does work. What does not work is a callback that was absent
 * then: it was never registered, so nothing will call it, however many times it
 * is passed afterwards. This warns about that case, and about the unstable
 * inline functions that usually cause it.
 *
 * Kept as a hook because the comparison spans renders: it remembers the
 * previous set in a ref and reports the change from an effect, after commit.
 *
 * @internal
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
          'Callbacks that were not defined when the Connector was created are not ' +
          'registered, so they will not run. ' +
          'Consider memoizing callback functions ' +
          'with useCallback to maintain stable references.'
      )
    }

    hasRenderedRef.current = true
    previousCallbacksRef.current = callbacks
  })
}
