import { useEffect, useRef } from 'react'

import type { Maybe, QuilttClient, QuilttJWT } from '@quiltt/core'
import { GlobalStorage, SESSION_STORAGE_KEY } from '@quiltt/core'

import { isDeepEqual } from '@/utils'

// The session each client's cache was last built for. A client passed in through `graphqlClient`
// outlives this provider, so a remount cannot assume the cache belongs to the session it restores
// from storage.
const cacheSessionOwners = new WeakMap<QuilttClient, string | null>()

/**
 * Keeps the Apollo client's cache belonging to the current session, resetting it
 * when the session changes or a reused client was inherited from another session.
 * The cache is an external store, so this sync lives in a hook rather than the
 * provider component.
 *
 * @internal
 */
export const useApolloSessionCache = ({
  apolloClient,
  session,
  restored,
}: {
  apolloClient: QuilttClient
  session: Maybe<QuilttJWT> | undefined
  restored: boolean
}) => {
  // The session the last run of the cache effect saw, and whether that session had been read. The
  // first session a mount reads is what the cache will belong to, so it is the baseline rather than a
  // change — but a render that has to match the server's cannot read storage, so its default is not a
  // baseline for anything. Keeping the two together means they cannot disagree.
  const previousSessionRef = useRef<{ session: typeof session; known: boolean }>({
    session,
    known: false,
  })

  // The session storage held before any effect could change it. A client handed in through
  // `graphqlClient` arrives with a cache that belongs to whatever session was in place then, and that
  // is the only moment the answer is still available: a saved token that has expired is cleared by
  // the first commit, before this provider has a session to compare against.
  const mountTokenRef = useRef<string | null | undefined>(undefined)
  if (mountTokenRef.current === undefined) {
    mountTokenRef.current = GlobalStorage.get(SESSION_STORAGE_KEY) ?? null
  }

  // The client this provider started with. Only that one can hold a cache from before this provider
  // existed: a client attached later was built by the app around the session it had at that point.
  const mountClientRef = useRef<QuilttClient | undefined>(undefined)

  // Reset the Apollo store when the session changes so data cached under a previous
  // session is never served to a different one.
  useEffect(() => {
    // Record what a client's cache arrived holding before deciding anything. Without this an
    // inherited cache has no owner: a session that ends during the first commit — a saved token
    // cleared while the session is still unread — would be recorded as belonging to nobody, and the
    // data it holds would stay available after the session ended.
    if (mountClientRef.current === undefined) mountClientRef.current = apolloClient

    if (!cacheSessionOwners.has(apolloClient)) {
      if (mountClientRef.current === apolloClient) {
        cacheSessionOwners.set(apolloClient, mountTokenRef.current ?? null)
      } else if (restored) {
        // Attached after the mount: `mountTokenRef` describes a client that is no longer in use, so
        // charging this cache to it would reset a cache the app built for the current session.
        cacheSessionOwners.set(apolloClient, session?.token ?? null)
      }
    }

    // Nothing can be decided about a session that has not been read yet. A render that has to match
    // the server's markup cannot read storage, so its empty session may be a stored one arriving
    // next; resetting or recording an owner then would either discard a cache that belongs to the
    // session rendered or hand this session's cache to that arrival.
    if (!restored) return

    const token = session?.token ?? null

    // A session this mount starts with is not a change, but its cache still has to belong to it: a
    // client passed in through `graphqlClient` outlives the provider, so a remount can inherit data
    // cached for a session this mount never rendered.
    const cacheSessionOwner = cacheSessionOwners.get(apolloClient)
    const inheritedFromAnotherSession =
      cacheSessionOwner !== undefined && cacheSessionOwner !== token

    const previous = previousSessionRef.current
    const changed = previous.known && !isDeepEqual(session, previous.session)

    if (inheritedFromAnotherSession || changed) {
      apolloClient.resetStore().catch(() => {
        // resetStore cancels and refetches active queries; the rejection it emits for the
        // cancelled in-flight queries is expected, so ignore it.
      })
    }

    // Recorded once the session is known, so the next mount can tell whose data this cache holds.
    cacheSessionOwners.set(apolloClient, token)
    previousSessionRef.current = { session, known: true }
  }, [session, restored, apolloClient])
}
