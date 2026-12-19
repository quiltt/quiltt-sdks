'use client'

import { createContext } from 'react'

/**
 * Outcome of validating the Session token passed to `QuilttAuthProvider`.
 *
 * - `none`: the provider was given no token.
 * - `pending`: the token is being validated, or its validation outcome belongs
 *   to a previous token.
 * - `validated`: the API confirmed the token and the session adopted it.
 * - `rejected`: the token is invalid, expired, or for another environment.
 * - `failed`: validation could not complete (network or server failure).
 * - `skipped`: another session replaced the session slot while the token was
 *   being checked, so the token was not adopted.
 */
export type QuilttAuthStatus = 'none' | 'pending' | 'validated' | 'rejected' | 'failed' | 'skipped'

export type QuilttAuthStateContextValue = {
  /** Session token the host passed to `QuilttAuthProvider`, when non-empty */
  token?: string
  /** Validation outcome for `token` */
  status: QuilttAuthStatus
  /**
   * Set once the session holds another token after `token` was validated and adopted,
   * such as one from `importSession` or `authenticateSession`. That session is newer
   * than `token`, not a stale one.
   */
  sessionReplaced?: true
}

/** @internal */
export const QuilttAuthState = createContext<QuilttAuthStateContextValue>({ status: 'none' })
