// Adapted from https://github.com/rmosolgo/graphql-ruby/blob/master/javascript_client/src/subscriptions/ActionCableLink.ts
import { ApolloLink } from '@apollo/client/core'
import type { Consumer } from '@rails/actioncable'
import { createConsumer } from '@rails/actioncable'
import { print } from 'graphql'
import { Observable } from 'rxjs'

import { endpointWebsockets } from '@/config'
import { type SessionTokenSource, sharedSessionTokenSource } from '@/session'
import { validateSessionToken } from '@/utils/token-validation'
import { createUniqueId } from '@/utils/unique-id'

type RequestResult = ApolloLink.Result<{ [key: string]: unknown }>
type ConnectionParams = object | ((operation: ApolloLink.Operation) => object)
type SubscriptionCallbacks = {
  connected?: (args?: { reconnected: boolean }) => void
  disconnected?: () => void
  received?: (payload: unknown) => void
}

/**
 * Apollo link that forwards GraphQL subscriptions over Rails Action Cable.
 */
export class ActionCableLink extends ApolloLink {
  cables: { [id: string]: Consumer }
  channelName: string
  actionName: string
  connectionParams: ConnectionParams
  callbacks: SubscriptionCallbacks
  session?: SessionTokenSource
  private channelCounts: { [token: string]: number }

  constructor(options: {
    channelName?: string
    actionName?: string
    connectionParams?: ConnectionParams
    callbacks?: SubscriptionCallbacks
    /**
     * Where to read the token the WebSocket connects with. Defaults to the shared store, which is
     * what a browser uses; a server render passes the same request-local session its other links
     * authenticate with, because the shared store holds no session for it.
     */
    session?: SessionTokenSource
  }) {
    super()
    this.cables = {}
    this.channelCounts = {}
    this.channelName = options.channelName || 'GraphqlChannel'
    this.actionName = options.actionName || 'execute'
    this.connectionParams = options.connectionParams || {}
    this.callbacks = options.callbacks || {}
    this.session = options.session
  }

  /**
   * Sends the operation over the Action Cable subscription channel.
   *
   * Does not call through to `next`; the request goes to ActionCable instead.
   */
  override request(
    operation: ApolloLink.Operation,
    _next: ApolloLink.ForwardFunction
  ): Observable<RequestResult> {
    const validation = validateSessionToken('for subscription', this.session)

    if (!validation.valid) {
      return new Observable((observer) => {
        observer.error(validation.error)
      })
    }

    const { token } = validation
    const consumer = this.consumerFor(token)

    return new Observable((observer) => {
      let cancelled = false
      // Action Cable can run a connection's commands out of order, so an unsubscribe sent before the
      // server answers the previous command can overtake it. Teardown waits for that answer.
      let awaitingServer = true
      // Action Cable routes messages by this ID, so a repeat would mix up two subscriptions' data.
      const channelId = createUniqueId()
      const actionName = this.actionName
      const connectionParams =
        typeof this.connectionParams === 'function'
          ? this.connectionParams(operation)
          : this.connectionParams

      const callbacks = this.callbacks
      const channel = consumer.subscriptions.create(
        // The SDK's own channel and subscription ID go last: Action Cable routes messages
        // by them, so connection params must not replace either.
        Object.assign({}, connectionParams, {
          channel: this.channelName,
          channelId: channelId,
        }),
        {
          connected: (args?: { reconnected: boolean }) => {
            if (cancelled) {
              close()
              return
            }
            awaitingServer = true
            channel.perform(actionName, {
              query: operation.query ? print(operation.query) : null,
              variables: operation.variables,
              // This is added for persisted operation support:
              operationId: (operation as { operationId?: string }).operationId,
              operationName: operation.operationName,
            })
            callbacks.connected?.(args)
          },

          received: (payload: { result: RequestResult; more: any }) => {
            awaitingServer = false
            if (cancelled) {
              close()
              return
            }

            if (payload?.result?.data || payload?.result?.errors) {
              observer.next(payload.result)
            }

            if (!payload?.more) {
              observer.complete()
            }

            callbacks.received?.(payload)
          },
          // Intentionally not guarded by `cancelled` - disconnected represents
          // the WebSocket connection state which users may want to know about
          // for cleanup/status purposes, even after the observable completes.
          disconnected: () => {
            awaitingServer = true
            callbacks.disconnected?.()
          },
        }
      )

      this.channelCounts[token] = (this.channelCounts[token] ?? 0) + 1

      let closed = false
      const close = () => {
        if (closed) return
        closed = true
        channel.unsubscribe()
        this.releaseChannel(token, consumer)
      }

      // Return teardown logic
      return () => {
        cancelled = true
        if (!awaitingServer) close()
      }
    })
  }

  /**
   * The consumer carrying every channel opened with `token`. A consumer left idle for a token the
   * session no longer holds is disconnected first, so rotating a session does not leave the old
   * socket open.
   */
  private consumerFor = (token: string): Consumer => {
    const existing = this.cables[token]
    if (existing) return existing

    for (const [id, consumer] of Object.entries(this.cables)) {
      if (id === token || (this.channelCounts[id] ?? 0) > 0) continue

      delete this.cables[id]
      consumer.disconnect()
    }

    // The token is a credential, so it is encoded rather than spliced into the query.
    this.cables[token] = createConsumer(`${endpointWebsockets}?token=${encodeURIComponent(token)}`)

    return this.cables[token]
  }

  /**
   * Gives up one channel's hold on `token`'s consumer, disconnecting it once nothing holds it and
   * the session has moved past that token.
   */
  private releaseChannel = (token: string, consumer: Consumer) => {
    const remaining = (this.channelCounts[token] ?? 1) - 1

    if (remaining > 0) {
      this.channelCounts[token] = remaining
      return
    }

    delete this.channelCounts[token]

    // The consumer for the session still in place is kept for the next subscription; one whose
    // token the session has moved past has nothing left to carry.
    if ((this.session ?? sharedSessionTokenSource).read() === token) return

    delete this.cables[token]
    consumer.disconnect()
  }
}
