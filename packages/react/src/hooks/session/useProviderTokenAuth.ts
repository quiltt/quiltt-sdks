import { useEffect, useMemo, useRef, useState } from 'react'

import type { QuilttAuthStateContextValue } from '@/contexts/QuilttAuthState'
import { useIsomorphicLayoutEffect } from '@/hooks/helpers/useIsomorphicLayoutEffect'

import type { ImportSession } from './useImportSession'

type ImportStatus = 'pending' | 'validated' | 'rejected' | 'failed' | 'skipped'

type ImportOutcome = {
  token: string
  status: ImportStatus
}

const VALIDATION_TIMEOUT_MS = 15_000

/**
 * Validates the token passed to `QuilttAuthProvider` against the API and reports
 * its status to the SDK. The ping is an external request tied to the token prop
 * and the session slot, so it runs in an effect inside this hook; the status
 * exposed to components is derived during render. A check that does not settle
 * within `VALIDATION_TIMEOUT_MS` reports `failed` so the caller can stop waiting.
 * A token another session replaced while it was checked reports `skipped`, and
 * is checked again once that session ends. A check superseded by a newer token or
 * attempt leaves the outcome to that attempt.
 *
 * @internal
 */
export const useProviderTokenAuth = (
  token: string | undefined,
  sessionToken: string | undefined,
  importSession: ImportSession
): QuilttAuthStateContextValue => {
  const [outcome, setOutcome] = useState<ImportOutcome | null>(null)
  // Tracks the session slot across renders so an externally cleared session can
  // be told apart from one that has not been imported yet.
  const previousSessionTokenRef = useRef<string | undefined>(undefined)
  // Each validation attempt gets an ID so a result from an older check cannot
  // overwrite the outcome of a newer one for the same token.
  const attemptRef = useRef(0)
  // The token whose check is still running. An unmount cancels the check, so a
  // remount that keeps the pending state has to start it again.
  const inFlightTokenRef = useRef<string | null>(null)
  const timeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const providerToken = typeof token === 'string' && token.length > 0 ? token : undefined
  // The token of the last committed render. A check reads this rather than the prop it was
  // started for, so a committed prop change suppresses the old check's session write before
  // its effect reruns. It is updated on commit, not during render: a render that suspends or
  // is discarded never supplied its token.
  const committedProviderTokenRef = useRef(providerToken)
  useIsomorphicLayoutEffect(() => {
    committedProviderTokenRef.current = providerToken
  }, [providerToken])

  useEffect(() => {
    const previousSessionToken = previousSessionTokenRef.current
    previousSessionTokenRef.current = sessionToken

    if (!providerToken) {
      attemptRef.current += 1
      inFlightTokenRef.current = null
      if (timeoutRef.current !== null) {
        clearTimeout(timeoutRef.current)
        timeoutRef.current = null
      }
      setOutcome((current) => (current === null ? current : null))
      return
    }

    const tokenChanged = outcome?.token !== providerToken
    // The slot emptying while this token is still passed (an expiry, a sign-out, or
    // the end of another session) re-imports it. Only the transition counts, so a
    // failed import does not retry on every render. A rejected token stays rejected.
    const sessionCleared =
      previousSessionToken !== undefined && !sessionToken && outcome?.status !== 'rejected'
    // A skipped check left the slot empty (a clear during the check), so nothing is going to
    // replace the token: check it again.
    const skippedWithoutSession =
      outcome !== null &&
      outcome.token === providerToken &&
      outcome.status === 'skipped' &&
      !sessionToken
    const checkCancelled =
      outcome?.status === 'pending' && inFlightTokenRef.current !== providerToken

    if (!tokenChanged && !sessionCleared && !skippedWithoutSession && !checkCancelled) return

    const startedToken = providerToken
    const attempt = attemptRef.current + 1
    attemptRef.current = attempt
    inFlightTokenRef.current = startedToken
    if (timeoutRef.current !== null) clearTimeout(timeoutRef.current)

    setOutcome((current) =>
      current && current.token === startedToken && current.status === 'pending'
        ? current
        : { token: startedToken, status: 'pending' }
    )

    const settle = (status: ImportStatus) => {
      if (attemptRef.current !== attempt) return
      inFlightTokenRef.current = null
      if (timeoutRef.current !== null) {
        clearTimeout(timeoutRef.current)
        timeoutRef.current = null
      }
      setOutcome((current) => {
        if (!current || current.token !== startedToken) return current
        // A check that outlives its deadline can still adopt the token, or find that
        // another session took the slot, so either result replaces the timeout's `failed`.
        const settles =
          current.status === 'pending' ||
          (current.status === 'failed' && (status === 'validated' || status === 'skipped'))
        return settles ? { token: startedToken, status } : current
      })
    }

    timeoutRef.current = setTimeout(() => {
      settle('failed')
    }, VALIDATION_TIMEOUT_MS)

    // `importSession` resolves `false` both for a rejected token and for a token whose session
    // slot moved on during the check. Only the first is a rejection; the second is retried when
    // the slot empties rather than held rejected for the token's lifetime. A check for a token
    // that is no longer supplied must not write to the session slot at all, and its `false` is
    // a cancellation rather than a rejection: the newer attempt owns the outcome.
    let skipped = false
    let superseded = false
    Promise.resolve(
      importSession(startedToken, {
        isCurrent: () => {
          const current =
            attemptRef.current === attempt && committedProviderTokenRef.current === startedToken
          if (!current) superseded = true
          return current
        },
        onSkipped: () => {
          skipped = true
        },
      })
    )
      .then((imported) => {
        if (superseded) return
        settle(imported ? 'validated' : skipped ? 'skipped' : 'rejected')
      })
      .catch(() => settle('failed'))
  }, [importSession, outcome, providerToken, sessionToken])

  useEffect(
    () => () => {
      attemptRef.current += 1
      inFlightTokenRef.current = null
      if (timeoutRef.current !== null) {
        clearTimeout(timeoutRef.current)
        timeoutRef.current = null
      }
    },
    []
  )

  return useMemo(() => {
    if (!providerToken) return { status: 'none' as const }

    const status = outcome && outcome.token === providerToken ? outcome.status : 'pending'
    // A validated token was written to the session before it settled, so a different
    // token there now was set afterwards.
    if (status === 'validated' && sessionToken && sessionToken !== providerToken) {
      return { token: providerToken, status, sessionReplaced: true as const }
    }
    return { token: providerToken, status }
  }, [outcome, providerToken, sessionToken])
}
