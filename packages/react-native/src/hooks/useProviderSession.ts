import { useEffect, useMemo, useRef } from 'react'

import type {
  ConnectorSDKCallbackError,
  ConnectorSDKCallbackMetadata,
  ConnectorSDKCallbacks,
} from '@quiltt/react'
import { ConnectorSDKEventType, useQuilttSession } from '@quiltt/react'
import { useQuilttAuthState } from '@quiltt/react/internal'

type ProviderSessionCallbacks = Pick<ConnectorSDKCallbacks, 'onEvent'>

type NotificationGuardRef = { current: boolean }

/** @internal */
export type ProviderSessionState = {
  providerToken?: string
  sessionToken?: string
  sessionReady: boolean
  sessionFailure: ConnectorSDKCallbackError | null
}

type ProviderSessionOptions = {
  connectorId: string
  failureNotifiedRef: NotificationGuardRef
  exitNotifiedRef: NotificationGuardRef
} & ProviderSessionCallbacks

/**
 * Reads the provider token's validation state and the session slot, derives
 * whether the Connector may be handed a session, and reports an `ExitError`
 * event when the provider token is rejected or cannot be verified. Like other
 * failures that show an Exit button, `onExit` and `onExitError` wait for the
 * end-user to press it. The notification shares the Connector's failure guard so
 * another startup path cannot notify the same callback twice. A token skipped
 * because another session replaced the slot is superseded by that session, so
 * the Connector is handed whichever session the slot holds.
 *
 * @internal
 */
export const useProviderSession = ({
  connectorId,
  failureNotifiedRef,
  exitNotifiedRef,
  onEvent,
}: ProviderSessionOptions): ProviderSessionState => {
  const { session, restored } = useQuilttSession()
  const authState = useQuilttAuthState()
  const providerToken =
    typeof authState?.token === 'string' && authState.token.length > 0 ? authState.token : undefined
  const providerStatus = providerToken ? (authState?.status ?? 'pending') : 'none'
  const sessionToken = session?.token
  const sessionReady = providerToken
    ? restored !== false &&
      (providerStatus === 'validated'
        ? sessionToken === providerToken || (!!sessionToken && authState?.sessionReplaced === true)
        : providerStatus === 'skipped' && !!sessionToken)
    : restored !== false
  const sessionFailure = useMemo<ConnectorSDKCallbackError | null>(() => {
    if (!providerToken) return null
    if (providerStatus === 'rejected') {
      return { code: 'session_unavailable', message: 'The session is no longer valid.' }
    }
    if (providerStatus === 'failed') {
      return { code: 'session_unavailable', message: 'The session could not be verified.' }
    }
    return null
  }, [providerStatus, providerToken])

  const notifiedFailureTokenRef = useRef<string | null>(null)
  const previousProviderTokenRef = useRef<string | undefined>(undefined)

  useEffect(() => {
    if (previousProviderTokenRef.current !== providerToken) {
      previousProviderTokenRef.current = providerToken
      failureNotifiedRef.current = false
      exitNotifiedRef.current = false
    }

    if (!sessionFailure) {
      notifiedFailureTokenRef.current = null
      return
    }
    if (!providerToken || notifiedFailureTokenRef.current === providerToken) return
    notifiedFailureTokenRef.current = providerToken

    if (failureNotifiedRef.current) return
    failureNotifiedRef.current = true

    const metadata: ConnectorSDKCallbackMetadata = { connectorId, error: sessionFailure }
    onEvent?.(ConnectorSDKEventType.ExitError, metadata)
  }, [connectorId, exitNotifiedRef, failureNotifiedRef, onEvent, providerToken, sessionFailure])

  return useMemo(
    () => ({ providerToken, sessionToken, sessionReady, sessionFailure }),
    [providerToken, sessionFailure, sessionReady, sessionToken]
  )
}
