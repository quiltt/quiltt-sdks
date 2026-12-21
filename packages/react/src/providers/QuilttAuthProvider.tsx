'use client'

import type { FC, PropsWithChildren } from 'react'
import { useMemo, useRef } from 'react'

import { ApolloProvider } from '@apollo/client/react'
import { createVersionLink, HeadersLink, InMemoryCache, QuilttClient } from '@quiltt/core'

import { QuilttAuthState } from '@/contexts/QuilttAuthState'
import { useQuilttSession } from '@/hooks'
import { useApolloSessionCache } from '@/hooks/session/useApolloSessionCache'
import { useProviderTokenAuth } from '@/hooks/session/useProviderTokenAuth'
import { getPlatformInfo, isDeepEqual } from '@/utils'

export type QuilttAuthProviderProps = PropsWithChildren & {
  /**
   * A custom QuilttClient instance to use instead of the default.
   * Note: When provided, the `headers` prop is ignored since the custom client
   * manages its own link chain. To add custom headers with a custom client,
   * include a HeadersLink in your client's customLinks option.
   */
  graphqlClient?: QuilttClient
  /**
   * Custom headers to include with every GraphQL request.
   * Only applies when using the default client (i.e., when `graphqlClient` is not provided).
   * For Quiltt internal usage. Not intended for public use.
   * @internal
   */
  headers?: Record<string, string>
  /** The Quiltt Session token obtained from the server */
  token?: string
}

/**
 * Provides the Apollo client every Quiltt hook and component below it uses, and keeps that client's
 * cache belonging to the current session.
 *
 * A `token` passed in is validated against the API and adopted into the session in an effect, so
 * children render immediately — the session arrives a render later. The store is reset when the
 * session changes, and when a reused client's cache belongs to a different session, but not for the
 * session a mount starts with: that is a restore, not a sign-in. {@link useSession}
 */
export const QuilttAuthProvider: FC<QuilttAuthProviderProps> = ({
  graphqlClient,
  headers,
  token,
  children,
}) => {
  const { session, importSession, restored } = useQuilttSession()
  const previousHeadersRef = useRef<Record<string, string> | undefined>(undefined)

  // Stabilize headers using deep comparison to prevent unnecessary client recreation
  // when consumers pass inline object literals
  const stableHeaders = useMemo(() => {
    if (isDeepEqual(headers, previousHeadersRef.current)) {
      return previousHeadersRef.current
    }
    previousHeadersRef.current = headers
    return headers
  }, [headers])

  // Memoize the client to avoid unnecessary re-renders
  const apolloClient = useMemo(() => {
    if (graphqlClient) return graphqlClient

    const customLinks = stableHeaders ? [new HeadersLink({ headers: stableHeaders })] : undefined

    return new QuilttClient({
      cache: new InMemoryCache(),
      versionLink: createVersionLink(getPlatformInfo()),
      customLinks,
    })
  }, [graphqlClient, stableHeaders])

  const authState = useProviderTokenAuth(token, session?.token, importSession)
  useApolloSessionCache({ apolloClient, session, restored })

  return (
    <QuilttAuthState.Provider value={authState}>
      <ApolloProvider client={apolloClient}>{children}</ApolloProvider>
    </QuilttAuthState.Provider>
  )
}
