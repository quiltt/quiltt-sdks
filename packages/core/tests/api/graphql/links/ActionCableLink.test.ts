import { beforeEach, describe, expect, it, vi } from 'vitest'

import { type ApolloLink, gql } from '@apollo/client/core'
import { createConsumer } from '@rails/actioncable'
import { Observable } from 'rxjs'

import { ActionCableLink } from '@/api/graphql/links/ActionCableLink'
import { GlobalStorage } from '@/storage'

vi.mock('@/storage', () => ({
  GlobalStorage: {
    get: vi.fn(() => null as string | null),
    set: vi.fn(),
  },
}))

vi.mock('@/auth/json-web-token', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/auth/json-web-token')>()),
  JsonWebTokenParse: vi.fn(),
}))

vi.mock('@rails/actioncable', () => ({
  createConsumer: vi.fn(),
}))

vi.mock('graphql', () => {
  // Create a custom GraphQLError class for testing
  class MockGraphQLError extends Error {
    extensions?: Record<string, any>
    constructor(message: string, options?: { extensions?: Record<string, any> }) {
      super(message)
      this.name = 'GraphQLError'
      if (options?.extensions) {
        this.extensions = options.extensions
      }
    }
  }

  return {
    GraphQLError: MockGraphQLError,
    print: vi.fn().mockReturnValue('printed query'),
  }
})

describe('ActionCableLink', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.mocked(GlobalStorage.get).mockReturnValue('some_token')
  })

  it('should emit GraphQLError if no token is available', async () => {
    vi.mocked(GlobalStorage.get).mockReturnValue(null)
    const link = new ActionCableLink({})
    const dummyNextLink = (_operation: ApolloLink.Operation) =>
      new Observable<ApolloLink.Result>((subscriber) => {
        subscriber.next({})
        subscriber.complete()
      })
    const mockQuery = gql`
      {
        mockField
      }
    `
    const operation = { query: mockQuery } as ApolloLink.Operation
    const observable = link.request(operation, dummyNextLink)

    await new Promise<void>((resolve, reject) => {
      observable.subscribe({
        error: (error) => {
          try {
            expect(error.name).toBe('GraphQLError')
            expect(error.message).toBe('No session token available for subscription')
            expect(error.extensions?.code).toBe('UNAUTHENTICATED')
            expect(error.extensions?.reason).toBe('NO_TOKEN')
            expect(GlobalStorage.get).toHaveBeenCalledWith('session')
            resolve()
          } catch (e) {
            reject(e)
          }
        },
      })
    })
  })

  it('should authenticate the socket with the supplied session source, not the shared store', () => {
    vi.mocked(GlobalStorage.get).mockReturnValue('shared_token')
    vi.mocked(createConsumer).mockReturnValue({
      subscriptions: { create: vi.fn() },
      disconnect: vi.fn(),
    } as any)

    const link = new ActionCableLink({ session: { read: () => 'request_token' } })
    const dummyNextLink = (_operation: ApolloLink.Operation) =>
      new Observable<ApolloLink.Result>((subscriber) => {
        subscriber.next({})
        subscriber.complete()
      })
    const mockQuery = gql`
      {
        mockField
      }
    `

    link.request({ query: mockQuery } as ApolloLink.Operation, dummyNextLink)

    expect(createConsumer).toHaveBeenCalledWith(expect.stringContaining('token=request_token'))
    expect(GlobalStorage.get).not.toHaveBeenCalled()
  })

  it('should report no token when the supplied session source is empty', async () => {
    vi.mocked(GlobalStorage.get).mockReturnValue('shared_token')

    const link = new ActionCableLink({ session: { read: () => null } })
    const dummyNextLink = (_operation: ApolloLink.Operation) =>
      new Observable<ApolloLink.Result>((subscriber) => {
        subscriber.next({})
        subscriber.complete()
      })
    const mockQuery = gql`
      {
        mockField
      }
    `

    const observable = link.request({ query: mockQuery } as ApolloLink.Operation, dummyNextLink)

    await new Promise<void>((resolve, reject) => {
      observable.subscribe({
        error: (error) => {
          try {
            expect(error.extensions?.reason).toBe('NO_TOKEN')
            expect(createConsumer).not.toHaveBeenCalled()
            resolve()
          } catch (e) {
            reject(e)
          }
        },
      })
    })
  })

  it('should create a consumer and subscription when a token is present', () => {
    const link = new ActionCableLink({})
    const dummyNextLink = (_operation: ApolloLink.Operation) =>
      new Observable<ApolloLink.Result>((subscriber) => {
        subscriber.next({})
        subscriber.complete()
      })
    const mockQuery = gql`
      {
        mockField
      }
    `
    const operation = { query: mockQuery } as ApolloLink.Operation
    const result = link.request(operation, dummyNextLink)

    expect(result).toBeInstanceOf(Observable)
    expect(GlobalStorage.get).toHaveBeenCalledWith('session')
  })

  it('should manage subscriptions correctly', async () => {
    const subscription = {
      perform: vi.fn(),
      unsubscribe: vi.fn(),
    }

    const consumer = {
      subscriptions: {
        create: vi.fn(() => subscription),
      },
      disconnect: vi.fn(),
    }

    vi.mocked(createConsumer).mockReturnValue(consumer as any)

    const createdConsumer = createConsumer('ws://example.com')

    const createdSubscription = createdConsumer.subscriptions.create('TestChannel', {})

    createdSubscription.perform('action', { data: 'test' })

    expect(createdConsumer.subscriptions.create).toHaveBeenCalledWith('TestChannel', {})
    expect(createdSubscription.perform).toHaveBeenCalledWith('action', { data: 'test' })

    createdSubscription.unsubscribe()

    expect(createdSubscription.unsubscribe).toHaveBeenCalled()

    createdConsumer.disconnect()
    expect(createdConsumer.disconnect).toHaveBeenCalled()
  })

  it('should execute Observable callback and create ActionCable subscription when subscribed', async () => {
    const mockSubscription = {
      perform: vi.fn(),
      unsubscribe: vi.fn(),
    }

    const mockConsumer = {
      subscriptions: {
        create: vi.fn((_config, handlers) => {
          setTimeout(() => {
            handlers.received({ result: { data: {} }, more: false })
          }, 0)
          return mockSubscription
        }),
      },
      disconnect: vi.fn(),
    }

    vi.mocked(createConsumer).mockReturnValue(mockConsumer as any)

    const link = new ActionCableLink({})
    const mockQuery = gql`
      query TestQuery {
        mockField
      }
    `
    const operation = {
      query: mockQuery,
      variables: { test: 'value' },
      operationName: 'TestQuery',
      extensions: {},
      setContext: () => {},
      getContext: () => ({}),
    } as unknown as ApolloLink.Operation

    const dummyNextLink = (_operation: ApolloLink.Operation) =>
      new Observable<ApolloLink.Result>((subscriber) => {
        subscriber.next({})
        subscriber.complete()
      })

    const observable = link.request(operation, dummyNextLink)

    expect(observable).toBeInstanceOf(Observable)

    await new Promise<void>((resolve) => {
      observable?.subscribe({
        complete: () => {
          expect(mockConsumer.subscriptions.create).toHaveBeenCalled()
          resolve()
        },
      })
    })
  })

  it('should handle connectionParams as a function', async () => {
    const connectionParamsFn = vi.fn((op: ApolloLink.Operation) => ({
      customParam: op.operationName,
    }))

    const mockSubscription = {
      perform: vi.fn(),
      unsubscribe: vi.fn(),
    }

    const mockConsumer = {
      subscriptions: {
        create: vi.fn((_config, handlers) => {
          setTimeout(() => {
            handlers.received({ result: { data: {} }, more: false })
          }, 0)
          return mockSubscription
        }),
      },
      disconnect: vi.fn(),
    }

    vi.mocked(createConsumer).mockReturnValue(mockConsumer as any)

    const link = new ActionCableLink({
      connectionParams: connectionParamsFn,
    })

    const mockQuery = gql`
      query TestQuery {
        mockField
      }
    `
    const operation = {
      query: mockQuery,
      variables: {},
      operationName: 'TestQuery',
    } as ApolloLink.Operation

    const dummyNextLink = (_operation: ApolloLink.Operation) =>
      new Observable<ApolloLink.Result>((subscriber) => {
        subscriber.next({})
        subscriber.complete()
      })

    const observable = link.request(operation, dummyNextLink)

    await new Promise<void>((resolve) => {
      observable?.subscribe({
        complete: () => {
          expect(connectionParamsFn).toHaveBeenCalledWith(operation)
          resolve()
        },
      })
    })
  })

  it('should call channel.perform when connected callback is triggered', async () => {
    const mockPerform = vi.fn()
    const mockSubscription = {
      perform: mockPerform,
      unsubscribe: vi.fn(),
    }

    const mockConsumer = {
      subscriptions: {
        create: vi.fn((_config, handlers) => {
          setTimeout(() => {
            handlers.connected()
            handlers.received({ result: { data: {} }, more: false })
          }, 0)
          return mockSubscription
        }),
      },
      disconnect: vi.fn(),
    }

    vi.mocked(createConsumer).mockReturnValue(mockConsumer as any)

    const link = new ActionCableLink({})
    const mockQuery = gql`
      query TestQuery {
        mockField
      }
    `
    const operation = {
      query: mockQuery,
      variables: { var1: 'test' },
      operationName: 'TestQuery',
      extensions: {},
      setContext: () => {},
      getContext: () => ({}),
    } as unknown as ApolloLink.Operation

    const dummyNextLink = (_operation: ApolloLink.Operation) =>
      new Observable<ApolloLink.Result>((subscriber) => {
        subscriber.next({})
        subscriber.complete()
      })

    const observable = link.request(operation, dummyNextLink)

    await new Promise<void>((resolve) => {
      observable?.subscribe({
        complete: () => {
          expect(mockPerform).toHaveBeenCalledWith('execute', {
            query: 'printed query',
            variables: { var1: 'test' },
            operationId: undefined,
            operationName: 'TestQuery',
          })
          resolve()
        },
      })
    })
  })

  it('should handle received callback with data', async () => {
    const mockSubscription = {
      perform: vi.fn(),
      unsubscribe: vi.fn(),
    }

    const mockConsumer = {
      subscriptions: {
        create: vi.fn((_config, handlers) => {
          setTimeout(() => {
            handlers.received({ result: { data: { test: 'value' } }, more: false })
          }, 0)
          return mockSubscription
        }),
      },
      disconnect: vi.fn(),
    }

    vi.mocked(createConsumer).mockReturnValue(mockConsumer as any)

    const link = new ActionCableLink({})
    const mockQuery = gql`
      query TestQuery {
        mockField
      }
    `
    const operation = {
      query: mockQuery,
      variables: {},
      operationName: 'TestQuery',
    } as unknown as ApolloLink.Operation

    const dummyNextLink = (_operation: ApolloLink.Operation) =>
      new Observable<ApolloLink.Result>((subscriber) => {
        subscriber.next({})
        subscriber.complete()
      })

    const observable = link.request(operation, dummyNextLink)

    await new Promise<void>((resolve) => {
      observable?.subscribe({
        next: (result) => {
          expect(result).toEqual({ data: { test: 'value' } })
        },
        complete: () => {
          resolve()
        },
      })
    })
  })

  it('should handle received callback with errors', async () => {
    const mockSubscription = {
      perform: vi.fn(),
      unsubscribe: vi.fn(),
    }

    const mockConsumer = {
      subscriptions: {
        create: vi.fn((_config, handlers) => {
          setTimeout(() => {
            handlers.received({
              result: { errors: [{ message: 'Error occurred' }] },
              more: false,
            })
          }, 0)
          return mockSubscription
        }),
      },
      disconnect: vi.fn(),
    }

    vi.mocked(createConsumer).mockReturnValue(mockConsumer as any)

    const link = new ActionCableLink({})
    const mockQuery = gql`
      query TestQuery {
        mockField
      }
    `
    const operation = {
      query: mockQuery,
      variables: {},
      operationName: 'TestQuery',
    } as unknown as ApolloLink.Operation

    const dummyNextLink = (_operation: ApolloLink.Operation) =>
      new Observable<ApolloLink.Result>((subscriber) => {
        subscriber.next({})
        subscriber.complete()
      })

    const observable = link.request(operation, dummyNextLink)

    await new Promise<void>((resolve) => {
      observable?.subscribe({
        next: (result) => {
          expect(result).toEqual({ errors: [{ message: 'Error occurred' }] })
        },
        complete: () => {
          resolve()
        },
      })
    })
  })

  it('should continue receiving when more: true', async () => {
    const mockSubscription = {
      perform: vi.fn(),
      unsubscribe: vi.fn(),
    }

    let callCount = 0
    const mockConsumer = {
      subscriptions: {
        create: vi.fn((_config, handlers) => {
          setTimeout(() => {
            handlers.received({ result: { data: { part1: 'data' } }, more: true })
            setTimeout(() => {
              handlers.received({ result: { data: { part2: 'data' } }, more: false })
            }, 10)
          }, 0)
          return mockSubscription
        }),
      },
      disconnect: vi.fn(),
    }

    vi.mocked(createConsumer).mockReturnValue(mockConsumer as any)

    const link = new ActionCableLink({})
    const mockQuery = gql`
      query TestQuery {
        mockField
      }
    `
    const operation = {
      query: mockQuery,
      variables: {},
      operationName: 'TestQuery',
    } as unknown as ApolloLink.Operation

    const dummyNextLink = (_operation: ApolloLink.Operation) =>
      new Observable<ApolloLink.Result>((subscriber) => {
        subscriber.next({})
        subscriber.complete()
      })

    const observable = link.request(operation, dummyNextLink)

    await new Promise<void>((resolve) => {
      observable?.subscribe({
        next: () => {
          callCount++
        },
        complete: () => {
          expect(callCount).toBe(2)
          resolve()
        },
      })
    })
  })

  it('should handle operation with null query', async () => {
    const mockSubscription = {
      perform: vi.fn(),
      unsubscribe: vi.fn(),
    }

    const mockConsumer = {
      subscriptions: {
        create: vi.fn((_config, handlers) => {
          setTimeout(() => {
            handlers.connected()
            handlers.received({ result: { data: {} }, more: false })
          }, 0)
          return mockSubscription
        }),
      },
      disconnect: vi.fn(),
    }

    vi.mocked(createConsumer).mockReturnValue(mockConsumer as any)

    const link = new ActionCableLink({})
    const operation = {
      query: null,
      variables: {},
      operationName: 'TestQuery',
      extensions: {},
      setContext: () => {},
      getContext: () => ({}),
    } as any

    const dummyNextLink = (_operation: ApolloLink.Operation) =>
      new Observable<ApolloLink.Result>((subscriber) => {
        subscriber.next({})
        subscriber.complete()
      })

    const observable = link.request(operation, dummyNextLink)

    await new Promise<void>((resolve) => {
      observable?.subscribe({
        complete: () => {
          expect(mockSubscription.perform).toHaveBeenCalledWith('execute', {
            query: null,
            variables: {},
            operationId: undefined,
            operationName: 'TestQuery',
          })
          resolve()
        },
      })
    })
  })

  it('should handle operation with operationId for persisted queries', async () => {
    const mockSubscription = {
      perform: vi.fn(),
      unsubscribe: vi.fn(),
    }

    const mockConsumer = {
      subscriptions: {
        create: vi.fn((_config, handlers) => {
          setTimeout(() => {
            handlers.connected()
            handlers.received({ result: { data: {} }, more: false })
          }, 0)
          return mockSubscription
        }),
      },
      disconnect: vi.fn(),
    }

    vi.mocked(createConsumer).mockReturnValue(mockConsumer as any)

    const link = new ActionCableLink({})
    const mockQuery = gql`
      query TestQuery {
        mockField
      }
    `
    const operation = {
      query: mockQuery,
      variables: {},
      operationName: 'TestQuery',
      operationId: 'abc123',
      extensions: {},
      setContext: () => {},
      getContext: () => ({}),
    } as any

    const dummyNextLink = (_operation: ApolloLink.Operation) =>
      new Observable<ApolloLink.Result>((subscriber) => {
        subscriber.next({})
        subscriber.complete()
      })

    const observable = link.request(operation, dummyNextLink)

    await new Promise<void>((resolve) => {
      observable?.subscribe({
        complete: () => {
          expect(mockSubscription.perform).toHaveBeenCalledWith('execute', {
            query: 'printed query',
            variables: {},
            operationId: 'abc123',
            operationName: 'TestQuery',
          })
          resolve()
        },
      })
    })
  })

  it('should skip observer.next when payload has no data or errors', async () => {
    const mockSubscription = {
      perform: vi.fn(),
      unsubscribe: vi.fn(),
    }

    const nextSpy = vi.fn()

    const mockConsumer = {
      subscriptions: {
        create: vi.fn((_config, handlers) => {
          setTimeout(() => {
            handlers.received({ result: {}, more: false })
          }, 0)
          return mockSubscription
        }),
      },
      disconnect: vi.fn(),
    }

    vi.mocked(createConsumer).mockReturnValue(mockConsumer as any)

    const link = new ActionCableLink({})
    const mockQuery = gql`
      query TestQuery {
        mockField
      }
    `
    const operation = {
      query: mockQuery,
      variables: {},
      operationName: 'TestQuery',
      extensions: {},
      setContext: () => {},
      getContext: () => ({}),
    } as unknown as ApolloLink.Operation

    const dummyNextLink = (_operation: ApolloLink.Operation) =>
      new Observable<ApolloLink.Result>((subscriber) => {
        subscriber.next({})
        subscriber.complete()
      })

    const observable = link.request(operation, dummyNextLink)

    await new Promise<void>((resolve) => {
      observable?.subscribe({
        next: nextSpy,
        complete: () => {
          expect(nextSpy).not.toHaveBeenCalled()
          resolve()
        },
      })
    })
  })

  it('should use custom channelName and actionName when provided', async () => {
    const mockPerform = vi.fn()
    const mockSubscription = {
      perform: mockPerform,
      unsubscribe: vi.fn(),
    }

    const mockConsumer = {
      subscriptions: {
        create: vi.fn((config, handlers) => {
          expect(config.channel).toBe('CustomChannel')
          setTimeout(() => {
            handlers.connected()
            handlers.received({ result: { data: {} }, more: false })
          }, 0)
          return mockSubscription
        }),
      },
      disconnect: vi.fn(),
    }

    vi.mocked(createConsumer).mockReturnValue(mockConsumer as any)

    const link = new ActionCableLink({
      channelName: 'CustomChannel',
      actionName: 'customAction',
    })

    const mockQuery = gql`
      query TestQuery {
        mockField
      }
    `
    const operation = {
      query: mockQuery,
      variables: {},
      operationName: 'TestQuery',
      extensions: {},
      setContext: () => {},
      getContext: () => ({}),
    } as unknown as ApolloLink.Operation

    const dummyNextLink = (_operation: ApolloLink.Operation) =>
      new Observable<ApolloLink.Result>((subscriber) => {
        subscriber.next({})
        subscriber.complete()
      })

    const observable = link.request(operation, dummyNextLink)

    await new Promise<void>((resolve) => {
      observable?.subscribe({
        complete: () => {
          expect(mockPerform).toHaveBeenCalledWith('customAction', expect.any(Object))
          resolve()
        },
      })
    })
  })

  it('should invoke custom connected callback when connection is established', async () => {
    const connectedCallback = vi.fn()
    const mockSubscription = {
      perform: vi.fn(),
      unsubscribe: vi.fn(),
    }

    const mockConsumer = {
      subscriptions: {
        create: vi.fn((_config, handlers) => {
          setTimeout(() => {
            handlers.connected({ reconnected: false })
            handlers.received({ result: { data: {} }, more: false })
          }, 0)
          return mockSubscription
        }),
      },
      disconnect: vi.fn(),
    }

    vi.mocked(createConsumer).mockReturnValue(mockConsumer as any)

    const link = new ActionCableLink({
      callbacks: {
        connected: connectedCallback,
      },
    })

    const mockQuery = gql`
      query TestQuery {
        mockField
      }
    `
    const operation = {
      query: mockQuery,
      variables: {},
      operationName: 'TestQuery',
    } as ApolloLink.Operation

    const dummyNextLink = (_operation: ApolloLink.Operation) =>
      new Observable<ApolloLink.Result>((subscriber) => {
        subscriber.next({})
        subscriber.complete()
      })

    const observable = link.request(operation, dummyNextLink)

    await new Promise<void>((resolve) => {
      observable?.subscribe({
        complete: () => {
          expect(connectedCallback).toHaveBeenCalledWith({ reconnected: false })
          resolve()
        },
      })
    })
  })

  it('should invoke custom disconnected callback when connection is lost', async () => {
    const disconnectedCallback = vi.fn()
    const mockSubscription = {
      perform: vi.fn(),
      unsubscribe: vi.fn(),
    }

    const mockConsumer = {
      subscriptions: {
        create: vi.fn((_config, handlers) => {
          setTimeout(() => {
            handlers.disconnected()
            handlers.received({ result: { data: {} }, more: false })
          }, 0)
          return mockSubscription
        }),
      },
      disconnect: vi.fn(),
    }

    vi.mocked(createConsumer).mockReturnValue(mockConsumer as any)

    const link = new ActionCableLink({
      callbacks: {
        disconnected: disconnectedCallback,
      },
    })

    const mockQuery = gql`
      query TestQuery {
        mockField
      }
    `
    const operation = {
      query: mockQuery,
      variables: {},
      operationName: 'TestQuery',
    } as ApolloLink.Operation

    const dummyNextLink = (_operation: ApolloLink.Operation) =>
      new Observable<ApolloLink.Result>((subscriber) => {
        subscriber.next({})
        subscriber.complete()
      })

    const observable = link.request(operation, dummyNextLink)

    await new Promise<void>((resolve) => {
      observable?.subscribe({
        complete: () => {
          expect(disconnectedCallback).toHaveBeenCalled()
          resolve()
        },
      })
    })
  })

  it('should invoke custom received callback when data is received', async () => {
    const receivedCallback = vi.fn()
    const mockSubscription = {
      perform: vi.fn(),
      unsubscribe: vi.fn(),
    }

    const mockConsumer = {
      subscriptions: {
        create: vi.fn((_config, handlers) => {
          setTimeout(() => {
            const payload = { result: { data: { test: 'value' } }, more: false }
            handlers.received(payload)
          }, 0)
          return mockSubscription
        }),
      },
      disconnect: vi.fn(),
    }

    vi.mocked(createConsumer).mockReturnValue(mockConsumer as any)

    const link = new ActionCableLink({
      callbacks: {
        received: receivedCallback,
      },
    })

    const mockQuery = gql`
      query TestQuery {
        mockField
      }
    `
    const operation = {
      query: mockQuery,
      variables: {},
      operationName: 'TestQuery',
    } as ApolloLink.Operation

    const dummyNextLink = (_operation: ApolloLink.Operation) =>
      new Observable<ApolloLink.Result>((subscriber) => {
        subscriber.next({})
        subscriber.complete()
      })

    const observable = link.request(operation, dummyNextLink)

    await new Promise<void>((resolve) => {
      observable?.subscribe({
        next: () => {},
        complete: () => {
          setTimeout(() => {
            expect(receivedCallback).toHaveBeenCalledWith({
              result: { data: { test: 'value' } },
              more: false,
            })
            resolve()
          }, 10)
        },
      })
    })
  })

  it('disconnects the consumer when its last channel closes and builds a new one next time', async () => {
    const mockSubscription = {
      perform: vi.fn(),
      unsubscribe: vi.fn(),
    }

    const mockConsumer = {
      subscriptions: {
        create: vi.fn((_config, handlers) => {
          setTimeout(() => {
            handlers.received({ result: { data: {} }, more: false })
          }, 0)
          return mockSubscription
        }),
      },
      disconnect: vi.fn(),
    }

    vi.mocked(createConsumer).mockReturnValue(mockConsumer as any)

    const link = new ActionCableLink({})
    const mockQuery = gql`
      query TestQuery {
        mockField
      }
    `
    const operation = {
      query: mockQuery,
      variables: {},
      operationName: 'TestQuery',
    } as ApolloLink.Operation

    const dummyNextLink = (_operation: ApolloLink.Operation) =>
      new Observable<ApolloLink.Result>((subscriber) => {
        subscriber.next({})
        subscriber.complete()
      })

    // First subscription
    const observable1 = link.request(operation, dummyNextLink)
    await new Promise<void>((resolve) => {
      observable1?.subscribe({
        complete: () => {
          resolve()
        },
      })
    })

    // An idle consumer is not kept: a sign-out or a new session must not leave its socket open.
    expect(mockConsumer.disconnect).toHaveBeenCalledTimes(1)

    // Second subscription with the same token builds a fresh consumer and disconnects it too.
    const observable2 = link.request(operation, dummyNextLink)
    await new Promise<void>((resolve) => {
      observable2?.subscribe({
        complete: () => {
          resolve()
        },
      })
    })

    expect(createConsumer).toHaveBeenCalledTimes(2)
    expect(mockConsumer.disconnect).toHaveBeenCalledTimes(2)
  })

  it('should create different consumers for different tokens', async () => {
    const mockSubscription = {
      perform: vi.fn(),
      unsubscribe: vi.fn(),
    }

    const mockConsumer = {
      subscriptions: {
        create: vi.fn((_config, handlers) => {
          setTimeout(() => {
            handlers.received({ result: { data: {} }, more: false })
          }, 0)
          return mockSubscription
        }),
      },
      disconnect: vi.fn(),
    }

    vi.mocked(createConsumer).mockReturnValue(mockConsumer as any)

    const link = new ActionCableLink({})
    const mockQuery = gql`
      query TestQuery {
        mockField
      }
    `
    const operation = {
      query: mockQuery,
      variables: {},
      operationName: 'TestQuery',
    } as ApolloLink.Operation

    const dummyNextLink = (_operation: ApolloLink.Operation) =>
      new Observable<ApolloLink.Result>((subscriber) => {
        subscriber.next({})
        subscriber.complete()
      })

    // First subscription with token1
    vi.mocked(GlobalStorage.get).mockReturnValue('token1')
    const observable1 = link.request(operation, dummyNextLink)
    await new Promise<void>((resolve) => {
      observable1?.subscribe({
        complete: () => {
          resolve()
        },
      })
    })

    // Second subscription with token2
    vi.mocked(GlobalStorage.get).mockReturnValue('token2')
    const observable2 = link.request(operation, dummyNextLink)
    await new Promise<void>((resolve) => {
      observable2?.subscribe({
        complete: () => {
          resolve()
        },
      })
    })

    // createConsumer should be called twice for different tokens
    expect(createConsumer).toHaveBeenCalledTimes(2)
    // Each subscription's consumer is disconnected once its channel closes.
    expect(mockConsumer.disconnect).toHaveBeenCalledTimes(2)
  })

  it('encodes the session token in the WebSocket URL', () => {
    const token = 'token&scope=all#frag'
    vi.mocked(GlobalStorage.get).mockReturnValue(token)
    vi.mocked(createConsumer).mockReturnValue({
      subscriptions: { create: vi.fn() },
      disconnect: vi.fn(),
    } as any)

    const link = new ActionCableLink({})
    link.request(
      { query: gql`{ mockField }` } as ApolloLink.Operation,
      (_operation) => new Observable<ApolloLink.Result>(() => {})
    )

    expect(createConsumer).toHaveBeenCalledWith(
      expect.stringContaining(`?token=${encodeURIComponent(token)}`)
    )
  })

  it('does not let connectionParams replace the channel or subscription ID', async () => {
    const mockSubscription = { perform: vi.fn(), unsubscribe: vi.fn() }
    let config: Record<string, unknown> | undefined

    const create = vi.fn((createConfig: Record<string, unknown>, handlers: any) => {
      config = createConfig
      setTimeout(() => {
        handlers.received({ result: { data: {} }, more: false })
      }, 0)
      return mockSubscription
    })

    vi.mocked(createConsumer).mockReturnValue({
      subscriptions: { create },
      disconnect: vi.fn(),
    } as any)

    const link = new ActionCableLink({
      connectionParams: { channel: 'OtherChannel', channelId: 'forced', apiKey: 'test-key' },
    })
    const operation = { query: gql`{ mockField }` } as ApolloLink.Operation

    const observable = link.request(
      operation,
      (_operation) => new Observable<ApolloLink.Result>((subscriber) => subscriber.complete())
    )

    await new Promise<void>((resolve) => {
      observable.subscribe({ complete: () => resolve() })
    })

    expect(config).toMatchObject({ channel: 'GraphqlChannel', apiKey: 'test-key' })
    expect(config?.channelId).not.toBe('forced')
    expect(config?.channelId).toEqual(expect.any(String))
  })

  it('disconnects the consumer when the server answers a cancelled channel', () => {
    const mockSubscription = { perform: vi.fn(), unsubscribe: vi.fn() }
    let received: ((payload: { result: unknown; more: boolean }) => void) | undefined

    const mockConsumer = {
      subscriptions: {
        create: vi.fn((_config, handlers) => {
          received = handlers.received
          return mockSubscription
        }),
      },
      disconnect: vi.fn(),
    }

    vi.mocked(createConsumer).mockReturnValue(mockConsumer as any)

    const link = new ActionCableLink({})
    const operation = { query: gql`{ mockField }` } as ApolloLink.Operation
    const observable = link.request(
      operation,
      (_operation) => new Observable<ApolloLink.Result>((subscriber) => subscriber.complete())
    )

    const subscription = observable.subscribe({ next: () => {} })

    // The unsubscribe waits for the server's answer, and the channel closing then disconnects its
    // consumer.
    subscription.unsubscribe()
    received?.({ result: { data: {} }, more: false })

    expect(mockSubscription.unsubscribe).toHaveBeenCalled()
    expect(mockConsumer.disconnect).toHaveBeenCalledTimes(1)
  })

  it('keeps the consumer while another channel still uses the token', () => {
    const mockSubscription = { perform: vi.fn(), unsubscribe: vi.fn() }
    const received: Array<(payload: { result: unknown; more: boolean }) => void> = []

    const mockConsumer = {
      subscriptions: {
        create: vi.fn((_config, handlers) => {
          received.push(handlers.received)
          return mockSubscription
        }),
      },
      disconnect: vi.fn(),
    }

    vi.mocked(GlobalStorage.get).mockReturnValue('shared_token')
    vi.mocked(createConsumer).mockReturnValue(mockConsumer as any)

    const link = new ActionCableLink({})
    const operation = { query: gql`{ mockField }` } as ApolloLink.Operation
    const next = (_operation: ApolloLink.Operation) =>
      new Observable<ApolloLink.Result>((subscriber) => subscriber.complete())

    const first = link.request(operation, next).subscribe({ next: () => {} })
    const second = link.request(operation, next).subscribe({ next: () => {} })

    vi.mocked(GlobalStorage.get).mockReturnValue('next_token')

    // The server answers each unsubscribe late, after the session has moved on.
    first.unsubscribe()
    received[0]({ result: { data: {} }, more: false })
    expect(mockConsumer.disconnect).not.toHaveBeenCalled()

    second.unsubscribe()
    received[1]({ result: { data: {} }, more: false })
    expect(mockConsumer.disconnect).toHaveBeenCalledTimes(1)
  })

  it('should handle connectionParams as a static object', async () => {
    const staticParams = { apiKey: 'test-key', version: '1.0' }
    const mockSubscription = {
      perform: vi.fn(),
      unsubscribe: vi.fn(),
    }

    const mockConsumer = {
      subscriptions: {
        create: vi.fn((config, handlers) => {
          expect(config).toMatchObject(staticParams)
          setTimeout(() => {
            handlers.received({ result: { data: {} }, more: false })
          }, 0)
          return mockSubscription
        }),
      },
      disconnect: vi.fn(),
    }

    vi.mocked(createConsumer).mockReturnValue(mockConsumer as any)

    const link = new ActionCableLink({
      connectionParams: staticParams,
    })

    const mockQuery = gql`
      query TestQuery {
        mockField
      }
    `
    const operation = {
      query: mockQuery,
      variables: {},
      operationName: 'TestQuery',
    } as ApolloLink.Operation

    const dummyNextLink = (_operation: ApolloLink.Operation) =>
      new Observable<ApolloLink.Result>((subscriber) => {
        subscriber.next({})
        subscriber.complete()
      })

    const observable = link.request(operation, dummyNextLink)

    await new Promise<void>((resolve) => {
      observable?.subscribe({
        complete: () => {
          expect(mockConsumer.subscriptions.create).toHaveBeenCalledWith(
            expect.objectContaining(staticParams),
            expect.any(Object)
          )
          resolve()
        },
      })
    })
  })

  it('should return observable that wraps ActionCable channel with closed property', async () => {
    const mockSubscription = {
      perform: vi.fn(),
      unsubscribe: vi.fn(),
      closed: false,
    }

    const mockConsumer = {
      subscriptions: {
        create: vi.fn((_config, handlers) => {
          // Trigger received to complete the test
          setTimeout(() => {
            handlers.received({ result: { data: {} }, more: false })
          }, 0)
          return mockSubscription
        }),
      },
      disconnect: vi.fn(),
    }

    vi.mocked(createConsumer).mockReturnValue(mockConsumer as any)

    const link = new ActionCableLink({})
    const mockQuery = gql`
      query TestQuery {
        mockField
      }
    `
    const operation = {
      query: mockQuery,
      variables: {},
      operationName: 'TestQuery',
    } as ApolloLink.Operation

    const dummyNextLink = (_operation: ApolloLink.Operation) =>
      new Observable<ApolloLink.Result>((subscriber) => {
        subscriber.next({})
        subscriber.complete()
      })

    const observable = link.request(operation, dummyNextLink)
    expect(observable).toBeInstanceOf(Observable)

    // Subscribe to trigger the channel creation
    await new Promise<void>((resolve) => {
      observable?.subscribe({
        complete: () => {
          // Verify the mock subscription was created and has closed: false
          expect(mockConsumer.subscriptions.create).toHaveBeenCalled()
          const createdChannel = mockConsumer.subscriptions.create.mock.results[0].value
          expect(createdChannel).toHaveProperty('closed', false)
          resolve()
        },
      })
    })
  })

  it('should construct websocket URL with token parameter', async () => {
    const token = 'test-token-123'
    vi.mocked(GlobalStorage.get).mockReturnValue(token)

    const mockSubscription = {
      perform: vi.fn(),
      unsubscribe: vi.fn(),
    }

    const mockConsumer = {
      subscriptions: {
        create: vi.fn((_config, handlers) => {
          setTimeout(() => {
            handlers.received({ result: { data: {} }, more: false })
          }, 0)
          return mockSubscription
        }),
      },
      disconnect: vi.fn(),
    }

    vi.mocked(createConsumer).mockReturnValue(mockConsumer as any)

    const link = new ActionCableLink({})
    const mockQuery = gql`
      query TestQuery {
        mockField
      }
    `
    const operation = {
      query: mockQuery,
      variables: {},
      operationName: 'TestQuery',
    } as ApolloLink.Operation

    const dummyNextLink = (_operation: ApolloLink.Operation) =>
      new Observable<ApolloLink.Result>((subscriber) => {
        subscriber.next({})
        subscriber.complete()
      })

    const observable = link.request(operation, dummyNextLink)

    await new Promise<void>((resolve) => {
      observable?.subscribe({
        complete: () => {
          expect(createConsumer).toHaveBeenCalledWith(expect.stringContaining(`?token=${token}`))
          resolve()
        },
      })
    })
  })

  it('should invoke all custom callbacks when provided together', async () => {
    const connectedCallback = vi.fn()
    const disconnectedCallback = vi.fn()
    const receivedCallback = vi.fn()

    const mockSubscription = {
      perform: vi.fn(),
      unsubscribe: vi.fn(),
    }

    const mockConsumer = {
      subscriptions: {
        create: vi.fn((_config, handlers) => {
          setTimeout(() => {
            handlers.connected({ reconnected: true })
            const payload = { result: { data: { test: 'data' } }, more: false }
            handlers.received(payload)
            handlers.disconnected()
          }, 0)
          return mockSubscription
        }),
      },
      disconnect: vi.fn(),
    }

    vi.mocked(createConsumer).mockReturnValue(mockConsumer as any)

    const link = new ActionCableLink({
      callbacks: {
        connected: connectedCallback,
        disconnected: disconnectedCallback,
        received: receivedCallback,
      },
    })

    const mockQuery = gql`
      query TestQuery {
        mockField
      }
    `
    const operation = {
      query: mockQuery,
      variables: {},
      operationName: 'TestQuery',
    } as ApolloLink.Operation

    const dummyNextLink = (_operation: ApolloLink.Operation) =>
      new Observable<ApolloLink.Result>((subscriber) => {
        subscriber.next({})
        subscriber.complete()
      })

    const observable = link.request(operation, dummyNextLink)

    await new Promise<void>((resolve) => {
      observable?.subscribe({
        next: () => {},
        complete: () => {
          setTimeout(() => {
            expect(connectedCallback).toHaveBeenCalledWith({ reconnected: true })
            expect(receivedCallback).toHaveBeenCalledWith({
              result: { data: { test: 'data' } },
              more: false,
            })
            expect(disconnectedCallback).toHaveBeenCalled()
            resolve()
          }, 10)
        },
      })
    })
  })

  it('should include channelId in subscription config', async () => {
    const mockSubscription = {
      perform: vi.fn(),
      unsubscribe: vi.fn(),
    }

    const mockConsumer = {
      subscriptions: {
        create: vi.fn((config, handlers) => {
          expect(config).toHaveProperty('channelId')
          expect(typeof config.channelId).toBe('string')
          setTimeout(() => {
            handlers.received({ result: { data: {} }, more: false })
          }, 0)
          return mockSubscription
        }),
      },
      disconnect: vi.fn(),
    }

    vi.mocked(createConsumer).mockReturnValue(mockConsumer as any)

    const link = new ActionCableLink({})
    const mockQuery = gql`
      query TestQuery {
        mockField
      }
    `
    const operation = {
      query: mockQuery,
      variables: {},
      operationName: 'TestQuery',
    } as ApolloLink.Operation

    const dummyNextLink = (_operation: ApolloLink.Operation) =>
      new Observable<ApolloLink.Result>((subscriber) => {
        subscriber.next({})
        subscriber.complete()
      })

    const observable = link.request(operation, dummyNextLink)

    await new Promise<void>((resolve) => {
      observable?.subscribe({
        complete: () => {
          resolve()
        },
      })
    })
  })

  it('should handle connected callback without arguments', async () => {
    const connectedCallback = vi.fn()
    const mockSubscription = {
      perform: vi.fn(),
      unsubscribe: vi.fn(),
    }

    const mockConsumer = {
      subscriptions: {
        create: vi.fn((_config, handlers) => {
          setTimeout(() => {
            handlers.connected()
            handlers.received({ result: { data: {} }, more: false })
          }, 0)
          return mockSubscription
        }),
      },
      disconnect: vi.fn(),
    }

    vi.mocked(createConsumer).mockReturnValue(mockConsumer as any)

    const link = new ActionCableLink({
      callbacks: {
        connected: connectedCallback,
      },
    })

    const mockQuery = gql`
      query TestQuery {
        mockField
      }
    `
    const operation = {
      query: mockQuery,
      variables: {},
      operationName: 'TestQuery',
    } as ApolloLink.Operation

    const dummyNextLink = (_operation: ApolloLink.Operation) =>
      new Observable<ApolloLink.Result>((subscriber) => {
        subscriber.next({})
        subscriber.complete()
      })

    const observable = link.request(operation, dummyNextLink)

    await new Promise<void>((resolve) => {
      observable?.subscribe({
        complete: () => {
          expect(connectedCallback).toHaveBeenCalledWith(undefined)
          resolve()
        },
      })
    })
  })

  it('should emit GraphQLError when attempting subscription without token', async () => {
    vi.mocked(GlobalStorage.get).mockReturnValue(null)

    const link = new ActionCableLink({})
    const mockQuery = gql`
      query TestQuery {
        mockField
      }
    `
    const operation = {
      query: mockQuery,
      variables: {},
      operationName: 'TestQuery',
    } as ApolloLink.Operation

    const dummyNextLink = (_operation: ApolloLink.Operation) =>
      new Observable<ApolloLink.Result>((subscriber) => {
        subscriber.next({})
        subscriber.complete()
      })

    const observable = link.request(operation, dummyNextLink)

    await new Promise<void>((resolve, reject) => {
      observable.subscribe({
        error: (error) => {
          try {
            expect(error.name).toBe('GraphQLError')
            expect(error.message).toBe('No session token available for subscription')
            expect(error.extensions?.code).toBe('UNAUTHENTICATED')
            expect(error.extensions?.reason).toBe('NO_TOKEN')
            resolve()
          } catch (e) {
            reject(e)
          }
        },
      })
    })
  })

  it('should emit GraphQLError and clear storage when token is expired', async () => {
    const { JsonWebTokenParse } = await import('@/auth/json-web-token')
    const mockToken = 'expired.token.here'
    const expiredTimestamp = Math.floor(Date.now() / 1000) - 3600 // 1 hour ago

    vi.mocked(GlobalStorage.get).mockReturnValue(mockToken)
    vi.mocked(JsonWebTokenParse).mockReturnValue({
      token: mockToken,
      claims: {
        exp: expiredTimestamp,
        iat: expiredTimestamp - 7200,
        iss: 'test',
        sub: 'test',
        aud: 'test',
        nbf: expiredTimestamp - 7200,
        jti: 'test',
        oid: 'test',
        eid: 'test',
        cid: 'test',
        aid: 'test',
        ver: 1,
        rol: 'manager',
      } as any,
    })

    const link = new ActionCableLink({})
    const mockQuery = gql`
      subscription TestSubscription {
        mockField
      }
    `
    const operation = {
      query: mockQuery,
      variables: {},
      operationName: 'TestSubscription',
    } as ApolloLink.Operation

    const dummyNextLink = (_operation: ApolloLink.Operation) =>
      new Observable<ApolloLink.Result>((subscriber) => {
        subscriber.next({})
        subscriber.complete()
      })

    const observable = link.request(operation, dummyNextLink)

    await new Promise<void>((resolve, reject) => {
      observable.subscribe({
        error: (error) => {
          try {
            expect(error.name).toBe('GraphQLError')
            expect(error.message).toBe('Session token has expired')
            expect(error.extensions?.code).toBe('UNAUTHENTICATED')
            expect(error.extensions?.reason).toBe('TOKEN_EXPIRED')
            expect(error.extensions?.expiredAt).toBe(expiredTimestamp)
            expect(GlobalStorage.set).toHaveBeenCalledWith('session', null)
            resolve()
          } catch (e) {
            reject(e)
          }
        },
      })
    })
  })

  it('should allow valid non-expired tokens through', async () => {
    const { JsonWebTokenParse } = await import('@/auth/json-web-token')
    const mockToken = 'valid.token.here'
    const futureTimestamp = Math.floor(Date.now() / 1000) + 3600 // 1 hour from now

    vi.mocked(GlobalStorage.get).mockReturnValue(mockToken)
    vi.mocked(JsonWebTokenParse).mockReturnValue({
      token: mockToken,
      claims: {
        exp: futureTimestamp,
        iat: Math.floor(Date.now() / 1000),
        iss: 'test',
        sub: 'test',
        aud: 'test',
        nbf: Math.floor(Date.now() / 1000),
        jti: 'test',
        oid: 'test',
        eid: 'test',
        cid: 'test',
        aid: 'test',
        ver: 1,
        rol: 'manager',
      } as any,
    })

    const mockSubscription = {
      perform: vi.fn(),
      unsubscribe: vi.fn(),
    }

    const mockConsumer = {
      subscriptions: {
        create: vi.fn(() => mockSubscription),
      },
      disconnect: vi.fn(),
    }

    const { createConsumer } = await import('@rails/actioncable')
    vi.mocked(createConsumer).mockReturnValue(mockConsumer as any)

    const link = new ActionCableLink({})
    const mockQuery = gql`
      subscription TestSubscription {
        mockField
      }
    `
    const operation = {
      query: mockQuery,
      variables: {},
      operationName: 'TestSubscription',
    } as ApolloLink.Operation

    const dummyNextLink = (_operation: ApolloLink.Operation) =>
      new Observable<ApolloLink.Result>((subscriber) => {
        subscriber.next({})
        subscriber.complete()
      })

    const observable = link.request(operation, dummyNextLink)

    expect(observable).toBeInstanceOf(Observable)
    expect(GlobalStorage.set).not.toHaveBeenCalled()
    expect(createConsumer).toHaveBeenCalled()
  })

  it('should ignore socket activity that arrives after teardown', () => {
    let handlers: {
      connected: () => void
      received: (payload: { result: unknown; more: boolean }) => void
    }
    const mockSubscription = {
      perform: vi.fn(),
      unsubscribe: vi.fn(),
    }

    const mockConsumer = {
      subscriptions: {
        create: vi.fn((_config, createdHandlers) => {
          handlers = createdHandlers
          return mockSubscription
        }),
      },
      disconnect: vi.fn(),
    }

    vi.mocked(createConsumer).mockReturnValue(mockConsumer as any)

    const link = new ActionCableLink({})
    const operation = {
      query: gql`
        query TestQuery {
          mockField
        }
      `,
      variables: {},
      operationName: 'TestQuery',
      extensions: {},
      setContext: () => {},
      getContext: () => ({}),
    } as unknown as ApolloLink.Operation

    const observable = link.request(operation, () => new Observable<ApolloLink.Result>(() => {}))

    const subscription = observable?.subscribe({})
    subscription?.unsubscribe()

    // A socket that connects late, or delivers a result after the subscriber went away, must not
    // perform actions or emit into a closed observer.
    handlers!.connected()
    handlers!.received({ result: { data: { late: true } }, more: false })

    expect(mockSubscription.perform).not.toHaveBeenCalled()
    expect(mockSubscription.unsubscribe).toHaveBeenCalled()
  })

  it('should give subscriptions opened at the same moment different channel IDs', () => {
    vi.spyOn(Date, 'now').mockReturnValue(1_700_000_000_000)
    vi.spyOn(Math, 'random').mockReturnValue(0.5)
    const create = vi.fn(() => ({ perform: vi.fn(), unsubscribe: vi.fn() }))
    vi.mocked(createConsumer).mockReturnValue({
      subscriptions: { create },
      disconnect: vi.fn(),
    } as any)

    const link = new ActionCableLink({})
    const operation = { variables: {} } as unknown as ApolloLink.Operation
    const next = () => new Observable<ApolloLink.Result>(() => {})
    link.request(operation, next).subscribe({})
    link.request(operation, next).subscribe({})
    vi.restoreAllMocks()

    const [first, second] = create.mock.calls.map(([params]: any[]) => params.channelId)
    expect(first).not.toBe(second)
  })

  describe('teardown', () => {
    const subscribe = () => {
      let handlers!: {
        connected: () => void
        received: (payload: { result: unknown; more: boolean }) => void
        disconnected: () => void
      }
      const channel = { perform: vi.fn(), unsubscribe: vi.fn() }
      const disconnect = vi.fn()
      const create = vi.fn((_config, createdHandlers) => {
        handlers = createdHandlers
        return channel
      })
      vi.mocked(createConsumer).mockReturnValue({
        subscriptions: { create },
        disconnect,
      } as any)

      const operation = {
        query: gql`
          subscription TestSubscription {
            mockField
          }
        `,
        variables: {},
        operationName: 'TestSubscription',
      } as unknown as ApolloLink.Operation
      const next = vi.fn()
      const subscription = new ActionCableLink({})
        .request(operation, () => new Observable<ApolloLink.Result>(() => {}))
        .subscribe({ next })

      return { channel, handlers, next, subscription }
    }

    it('should wait for the server to confirm the subscription before unsubscribing', () => {
      const { channel, handlers, subscription } = subscribe()

      subscription.unsubscribe()
      expect(channel.unsubscribe).not.toHaveBeenCalled()

      handlers.connected()
      expect(channel.unsubscribe).toHaveBeenCalledTimes(1)
      expect(channel.perform).not.toHaveBeenCalled()
    })

    it('should wait for the first response before unsubscribing', () => {
      const { channel, handlers, next, subscription } = subscribe()

      handlers.connected()
      subscription.unsubscribe()
      expect(channel.unsubscribe).not.toHaveBeenCalled()

      handlers.received({ result: { data: { late: true } }, more: true })
      expect(channel.unsubscribe).toHaveBeenCalledTimes(1)
      expect(next).not.toHaveBeenCalled()
    })

    it('should unsubscribe immediately once the server has responded', () => {
      const { channel, handlers, subscription } = subscribe()

      handlers.connected()
      handlers.received({ result: { data: { mockField: true } }, more: true })
      subscription.unsubscribe()

      expect(channel.unsubscribe).toHaveBeenCalledTimes(1)
    })

    it('should unsubscribe when the server ends the subscription', () => {
      const { channel, handlers } = subscribe()

      handlers.connected()
      handlers.received({ result: { data: { mockField: true } }, more: false })

      expect(channel.unsubscribe).toHaveBeenCalledTimes(1)
    })

    it('should wait for a new response after reconnecting without a disconnect event', () => {
      const { channel, handlers, subscription } = subscribe()

      handlers.connected()
      handlers.received({ result: { data: { mockField: true } }, more: true })
      handlers.connected()
      subscription.unsubscribe()
      expect(channel.unsubscribe).not.toHaveBeenCalled()

      handlers.received({ result: { data: { mockField: true } }, more: true })
      expect(channel.unsubscribe).toHaveBeenCalledTimes(1)
    })

    it('should wait for the reconnected subscription when torn down while disconnected', () => {
      const { channel, handlers, subscription } = subscribe()

      handlers.connected()
      handlers.received({ result: { data: { mockField: true } }, more: true })
      handlers.disconnected()
      subscription.unsubscribe()
      expect(channel.unsubscribe).not.toHaveBeenCalled()

      handlers.connected()
      expect(channel.unsubscribe).toHaveBeenCalledTimes(1)
      expect(channel.perform).toHaveBeenCalledTimes(1)
    })
  })
})
