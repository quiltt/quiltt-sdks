import type { SessionTokenSource } from '@/session'

import { ActionCableLink } from './ActionCableLink'

/**
 * Apollo link that subscribes to GraphQL subscriptions over Action Cable.
 *
 * Deliberately not marked as a client module: this is a plain class, not a React component, and
 * React Server Components extend that marker to every module bundled beside it, which would put
 * the config, storage and session values behind a client boundary. WebSocket access stays inside
 * the methods that need it, so importing this file on the server is safe.
 */
export class SubscriptionLink extends ActionCableLink {
  constructor(session?: SessionTokenSource) {
    super({ channelName: 'GraphQLChannel', session })
  }
}
