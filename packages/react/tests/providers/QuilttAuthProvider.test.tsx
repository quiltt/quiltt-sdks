import { Activity, Suspense, startTransition, use, useContext, useState } from 'react'

import { beforeEach, describe, expect, it, vi } from 'vitest'
import { act, render } from '@testing-library/react'

import { createVersionLink, InMemoryCache, QuilttClient, TerminatingLink } from '@quiltt/core'

import { QuilttAuthState } from '@/contexts/QuilttAuthState'
import { QuilttAuthProvider } from '@/providers/QuilttAuthProvider'
import { isDeepEqual } from '@/utils'

// Create a mock function outside to track calls
const mockImportSession = vi.fn()
// The provider asks `importSession` to report a skipped import and whether its check is current.
const expectImportSessionCalledWith = (token: string) => {
  expect(mockImportSession).toHaveBeenCalledWith(
    token,
    expect.objectContaining({
      isCurrent: expect.any(Function),
      onSkipped: expect.any(Function),
    })
  )
}
// Controllable session value for tests that exercise session-expiry behaviour
let mockSession: object | null | undefined = {}

// Controllable "storage has been read" flag; the cache effect does nothing until it is set.
let mockRestored: boolean | undefined

// Constructor arguments captured from the mocked `@quiltt/core` classes, so a test can assert what
// the provider actually built instead of only that it rendered.
const headersLinkCalls = vi.hoisted(() => [] as Array<{ options?: unknown }>)
const clientOptions = vi.hoisted(() => [] as Array<Record<string, unknown>>)

// Mock the useQuilttSession hook
vi.mock('@/hooks', () => ({
  useQuilttSession: () => ({
    get session() {
      return mockSession
    },
    get restored() {
      return mockRestored
    },
    importSession: mockImportSession,
  }),
}))

// Mock the utils
vi.mock('@/utils', () => ({
  isDeepEqual: vi.fn().mockReturnValue(true),
  getPlatformInfo: vi.fn().mockReturnValue('React/19.0.0; Chrome/120'),
}))

// Add mocks for Apollo Client
vi.mock('@apollo/client/react', () => ({
  ApolloProvider: ({ children }: any) => children,
}))

vi.mock('@quiltt/core', () => {
  class MockQuilttClient {
    // resetStore must return a promise since the provider chains .catch() on it
    resetStore = vi.fn(() => Promise.resolve())

    constructor(options?: Record<string, unknown>) {
      clientOptions.push(options ?? {})
    }
  }
  class MockInMemoryCache {}
  class MockTerminatingLink {}
  class MockApolloLink {}
  class MockHeadersLink {
    constructor(options?: unknown) {
      this.options = options
      headersLinkCalls.push(this)
    }

    options?: unknown
  }

  return {
    QuilttClient: MockQuilttClient,
    InMemoryCache: MockInMemoryCache,
    TerminatingLink: MockTerminatingLink,
    HeadersLink: MockHeadersLink,
    createVersionLink: vi.fn(() => new MockApolloLink()),
    // The provider reads the stored session during render to tell a mount-time restore apart from a
    // session change, so it needs the store even here.
    GlobalStorage: { get: () => undefined },
    SESSION_STORAGE_KEY: 'session',
  }
})

describe('QuilttAuthProvider', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mockImportSession.mockResolvedValue(true)
    mockSession = {} // reset to a truthy session before each test
    mockRestored = undefined
  })

  it('renders children correctly', () => {
    const { getByText } = render(
      <QuilttAuthProvider>
        <div>Test Child</div>
      </QuilttAuthProvider>
    )

    expect(getByText('Test Child')).toBeTruthy()
  })

  it('handles graphqlClient prop correctly', () => {
    const customClient = new QuilttClient({
      customLinks: [TerminatingLink],
      cache: new InMemoryCache(),
      versionLink: createVersionLink('Test'),
    })
    render(
      <QuilttAuthProvider graphqlClient={customClient}>
        <div>Test Child</div>
      </QuilttAuthProvider>
    )
  })

  it('handles token prop correctly', () => {
    const testToken = 'test-token'
    render(
      <QuilttAuthProvider token={testToken}>
        <div>Test Child</div>
      </QuilttAuthProvider>
    )
  })

  it('only calls importSession when token value changes, not when reference changes', () => {
    const token = 'test-token-123'

    // Initial render with token
    const { rerender } = render(
      <QuilttAuthProvider token={token}>
        <div>Test Child</div>
      </QuilttAuthProvider>
    )

    expect(mockImportSession).toHaveBeenCalledTimes(1)
    expectImportSessionCalledWith(token)

    // Rerender with same token value but new string instance
    rerender(
      <QuilttAuthProvider token={'test-token-123'}>
        <div>Test Child</div>
      </QuilttAuthProvider>
    )

    // Should NOT call importSession again since value is the same
    expect(mockImportSession).toHaveBeenCalledTimes(1)

    // Rerender with different token value
    rerender(
      <QuilttAuthProvider token="different-token">
        <div>Test Child</div>
      </QuilttAuthProvider>
    )

    // Should call importSession with new token
    expect(mockImportSession).toHaveBeenCalledTimes(2)
    expectImportSessionCalledWith('different-token')
  })

  it('allows re-importing same token after it becomes undefined', () => {
    const token = 'test-token-123'

    // Initial render with token
    const { rerender } = render(
      <QuilttAuthProvider token={token}>
        <div>Test Child</div>
      </QuilttAuthProvider>
    )

    expect(mockImportSession).toHaveBeenCalledTimes(1)
    expectImportSessionCalledWith(token)

    // Clear token (simulate logout or session end)
    rerender(
      <QuilttAuthProvider token={undefined}>
        <div>Test Child</div>
      </QuilttAuthProvider>
    )

    // importSession shouldn't be called with undefined
    expect(mockImportSession).toHaveBeenCalledTimes(1)

    // Re-import the same token (simulate re-login)
    rerender(
      <QuilttAuthProvider token={token}>
        <div>Test Child</div>
      </QuilttAuthProvider>
    )

    // Should call importSession again since ref was reset when token became undefined
    expect(mockImportSession).toHaveBeenCalledTimes(2)
    expectImportSessionCalledWith(token)
  })

  it('re-imports token when session expires while token prop is unchanged', () => {
    const token = 'test-token-123'

    // Render with token and an active session
    mockSession = { token }
    const { rerender } = render(
      <QuilttAuthProvider token={token}>
        <div>Test Child</div>
      </QuilttAuthProvider>
    )

    expect(mockImportSession).toHaveBeenCalledTimes(1)

    // Simulate expiration timer clearing the session while same token prop remains
    mockSession = null

    rerender(
      <QuilttAuthProvider token={token}>
        <div>Test Child</div>
      </QuilttAuthProvider>
    )

    // Must re-import to re-establish the session
    expect(mockImportSession).toHaveBeenCalledTimes(2)
    expectImportSessionCalledWith(token)
  })

  it('does not re-import when session changes to a new truthy value with unchanged token', () => {
    const token = 'stable-token'
    mockSession = { token }

    const { rerender } = render(
      <QuilttAuthProvider token={token}>
        <div>Test Child</div>
      </QuilttAuthProvider>
    )

    expect(mockImportSession).toHaveBeenCalledTimes(1)

    // Change session to a new truthy object while token stays the same.
    // This triggers the [token, session] effect but neither tokenChanged nor sessionExpired is true.
    mockSession = { token: 'new-session-data' }

    rerender(
      <QuilttAuthProvider token={token}>
        <div>Test Child</div>
      </QuilttAuthProvider>
    )

    expect(mockImportSession).toHaveBeenCalledTimes(1)
  })

  describe('auth state', () => {
    const readAuthState = () => {
      const seen: Array<{ token?: string; status: string }> = []
      const Consumer = () => {
        seen.push(useContext(QuilttAuthState))
        return null
      }
      return { seen, Consumer }
    }

    it('reports none when no token is passed', () => {
      const { seen, Consumer } = readAuthState()

      render(
        <QuilttAuthProvider>
          <Consumer />
        </QuilttAuthProvider>
      )

      expect(seen.at(-1)).toEqual({ status: 'none' })
    })

    it('reports pending while the token validates, then validated when adopted', async () => {
      let resolveImport!: (adopted: boolean) => void
      mockImportSession.mockImplementation(
        () =>
          new Promise<boolean>((resolve) => {
            resolveImport = resolve
          })
      )
      const { seen, Consumer } = readAuthState()

      render(
        <QuilttAuthProvider token="token-b">
          <Consumer />
        </QuilttAuthProvider>
      )
      expect(seen.at(-1)).toEqual({ token: 'token-b', status: 'pending' })

      await act(async () => {
        resolveImport(true)
      })
      expect(seen.at(-1)).toEqual({ token: 'token-b', status: 'validated' })
    })

    it('reports a session set after validation as replaced', async () => {
      mockSession = { token: 'token-b' }
      const { seen, Consumer } = readAuthState()

      const { rerender } = render(
        <QuilttAuthProvider token="token-b">
          <Consumer />
        </QuilttAuthProvider>
      )
      await act(async () => {})
      expect(seen.at(-1)).toEqual({ token: 'token-b', status: 'validated' })

      mockSession = { token: 'token-c' }
      rerender(
        <QuilttAuthProvider token="token-b">
          <Consumer />
        </QuilttAuthProvider>
      )

      expect(seen.at(-1)).toEqual({ token: 'token-b', status: 'validated', sessionReplaced: true })
      expect(mockImportSession).toHaveBeenCalledTimes(1)
    })

    it('does not report a stale session as replaced while the token validates', () => {
      mockImportSession.mockImplementation(() => new Promise<boolean>(() => {}))
      mockSession = { token: 'stale-token' }
      const { seen, Consumer } = readAuthState()

      render(
        <QuilttAuthProvider token="token-b">
          <Consumer />
        </QuilttAuthProvider>
      )

      expect(seen.at(-1)).toEqual({ token: 'token-b', status: 'pending' })
    })

    it('reports rejected when the token is not adopted', async () => {
      mockImportSession.mockResolvedValue(false)
      const { seen, Consumer } = readAuthState()

      render(
        <QuilttAuthProvider token="token-b">
          <Consumer />
        </QuilttAuthProvider>
      )
      await act(async () => {})

      expect(seen.at(-1)).toEqual({ token: 'token-b', status: 'rejected' })
    })

    it('reports failed when validation throws', async () => {
      mockImportSession.mockRejectedValue(new Error('network down'))
      const { seen, Consumer } = readAuthState()

      render(
        <QuilttAuthProvider token="token-b">
          <Consumer />
        </QuilttAuthProvider>
      )
      await act(async () => {})

      expect(seen.at(-1)).toEqual({ token: 'token-b', status: 'failed' })
    })

    it('ignores a late validation result for a token that has been replaced', async () => {
      let resolveFirst!: (adopted: boolean) => void
      mockImportSession
        .mockImplementationOnce(
          () =>
            new Promise<boolean>((resolve) => {
              resolveFirst = resolve
            })
        )
        .mockResolvedValue(true)
      const { seen, Consumer } = readAuthState()

      const { rerender } = render(
        <QuilttAuthProvider token="token-b">
          <Consumer />
        </QuilttAuthProvider>
      )
      rerender(
        <QuilttAuthProvider token="token-c">
          <Consumer />
        </QuilttAuthProvider>
      )

      await act(async () => {
        resolveFirst(true)
      })

      expect(seen.at(-1)).toEqual({ token: 'token-c', status: 'validated' })
      expect(seen).not.toContainEqual({ token: 'token-b', status: 'validated' })
    })

    it('ignores a late result from an older check of the same token', async () => {
      const token = 'token-b'
      mockSession = { token }
      let resolveFirst!: (adopted: boolean) => void
      let resolveSecond!: (adopted: boolean) => void
      mockImportSession
        .mockImplementationOnce(
          () =>
            new Promise<boolean>((resolve) => {
              resolveFirst = resolve
            })
        )
        .mockImplementationOnce(
          () =>
            new Promise<boolean>((resolve) => {
              resolveSecond = resolve
            })
        )
      const { seen, Consumer } = readAuthState()

      const { rerender } = render(
        <QuilttAuthProvider token={token}>
          <Consumer />
        </QuilttAuthProvider>
      )
      mockSession = null
      rerender(
        <QuilttAuthProvider token={token}>
          <Consumer />
        </QuilttAuthProvider>
      )
      expect(mockImportSession).toHaveBeenCalledTimes(2)

      await act(async () => {
        resolveFirst(false)
      })
      await act(async () => {
        resolveSecond(true)
      })

      expect(seen.at(-1)).toEqual({ token, status: 'validated' })
    })

    it('reports failed when validation does not settle before the deadline', async () => {
      vi.useFakeTimers()
      try {
        mockImportSession.mockImplementation(() => new Promise<boolean>(() => {}))
        const { seen, Consumer } = readAuthState()

        render(
          <QuilttAuthProvider token="token-b">
            <Consumer />
          </QuilttAuthProvider>
        )
        expect(seen.at(-1)).toEqual({ token: 'token-b', status: 'pending' })

        act(() => {
          vi.advanceTimersByTime(15_000)
        })

        expect(seen.at(-1)).toEqual({ token: 'token-b', status: 'failed' })
      } finally {
        vi.useRealTimers()
      }
    })

    it('returns to none when the token prop is cleared', async () => {
      const { seen, Consumer } = readAuthState()

      const { rerender } = render(
        <QuilttAuthProvider token="token-b">
          <Consumer />
        </QuilttAuthProvider>
      )
      await act(async () => {})
      expect(seen.at(-1)).toEqual({ token: 'token-b', status: 'validated' })

      rerender(
        <QuilttAuthProvider>
          <Consumer />
        </QuilttAuthProvider>
      )
      expect(seen.at(-1)).toEqual({ status: 'none' })
    })

    it('reports validated when a check that missed the deadline still adopts the token', async () => {
      vi.useFakeTimers()
      try {
        let resolveImport!: (adopted: boolean) => void
        mockImportSession.mockImplementation(
          () =>
            new Promise<boolean>((resolve) => {
              resolveImport = resolve
            })
        )
        const { seen, Consumer } = readAuthState()

        render(
          <QuilttAuthProvider token="token-b">
            <Consumer />
          </QuilttAuthProvider>
        )
        act(() => {
          vi.advanceTimersByTime(15_000)
        })
        expect(seen.at(-1)).toEqual({ token: 'token-b', status: 'failed' })

        await act(async () => {
          resolveImport(true)
        })

        expect(seen.at(-1)).toEqual({ token: 'token-b', status: 'validated' })
      } finally {
        vi.useRealTimers()
      }
    })

    it('reports skipped when a check that missed the deadline finds another session in the slot', async () => {
      vi.useFakeTimers()
      try {
        let resolveImport!: (adopted: boolean) => void
        let onSkipped: (() => void) | undefined
        mockImportSession.mockImplementationOnce(
          (_token: string, options?: { onSkipped?: () => void }) =>
            new Promise<boolean>((resolve) => {
              onSkipped = options?.onSkipped
              resolveImport = resolve
            })
        )
        const { seen, Consumer } = readAuthState()

        const { rerender } = render(
          <QuilttAuthProvider token="token-b">
            <Consumer />
          </QuilttAuthProvider>
        )
        mockSession = { token: 'replacement-token' }
        rerender(
          <QuilttAuthProvider token="token-b">
            <Consumer />
          </QuilttAuthProvider>
        )
        act(() => {
          vi.advanceTimersByTime(15_000)
        })
        expect(seen.at(-1)).toEqual({ token: 'token-b', status: 'failed' })

        await act(async () => {
          onSkipped?.()
          resolveImport(false)
        })

        expect(seen.at(-1)).toEqual({ token: 'token-b', status: 'skipped' })
      } finally {
        vi.useRealTimers()
      }
    })

    it('retries a failed token when a different stored session clears', async () => {
      mockSession = { token: 'stored-token' }
      mockImportSession.mockRejectedValueOnce(new Error('network down')).mockResolvedValue(true)
      const { seen, Consumer } = readAuthState()

      const { rerender } = render(
        <QuilttAuthProvider token="token-b">
          <Consumer />
        </QuilttAuthProvider>
      )
      await act(async () => {})
      expect(seen.at(-1)).toEqual({ token: 'token-b', status: 'failed' })

      mockSession = null
      rerender(
        <QuilttAuthProvider token="token-b">
          <Consumer />
        </QuilttAuthProvider>
      )
      await act(async () => {})

      expect(mockImportSession).toHaveBeenCalledTimes(2)
      expect(seen.at(-1)).toEqual({ token: 'token-b', status: 'validated' })
    })

    it('does not retry a rejected token when the session clears', async () => {
      mockSession = { token: 'stored-token' }
      mockImportSession.mockResolvedValue(false)
      const { seen, Consumer } = readAuthState()

      const { rerender } = render(
        <QuilttAuthProvider token="token-b">
          <Consumer />
        </QuilttAuthProvider>
      )
      await act(async () => {})

      mockSession = null
      rerender(
        <QuilttAuthProvider token="token-b">
          <Consumer />
        </QuilttAuthProvider>
      )
      await act(async () => {})

      expect(mockImportSession).toHaveBeenCalledTimes(1)
      expect(seen.at(-1)).toEqual({ token: 'token-b', status: 'rejected' })
    })

    it('reports skipped when another session replaced the slot during the check', async () => {
      let resolveImport!: (adopted: boolean) => void
      let onSkipped: (() => void) | undefined
      mockImportSession.mockImplementationOnce(
        (_token: string, options?: { onSkipped?: () => void }) =>
          new Promise<boolean>((resolve) => {
            onSkipped = options?.onSkipped
            resolveImport = resolve
          })
      )
      const { seen, Consumer } = readAuthState()

      const { rerender } = render(
        <QuilttAuthProvider token="token-b">
          <Consumer />
        </QuilttAuthProvider>
      )
      mockSession = { token: 'replacement-token' }
      rerender(
        <QuilttAuthProvider token="token-b">
          <Consumer />
        </QuilttAuthProvider>
      )

      await act(async () => {
        onSkipped?.()
        resolveImport(false)
      })

      expect(mockImportSession).toHaveBeenCalledTimes(1)
      expect(seen.at(-1)).toEqual({ token: 'token-b', status: 'skipped' })
    })

    it('retries a skipped token when the replacement session clears', async () => {
      let resolveImport!: (adopted: boolean) => void
      let onSkipped: (() => void) | undefined
      mockImportSession
        .mockImplementationOnce(
          (_token: string, options?: { onSkipped?: () => void }) =>
            new Promise<boolean>((resolve) => {
              onSkipped = options?.onSkipped
              resolveImport = resolve
            })
        )
        .mockResolvedValueOnce(true)
      const { seen, Consumer } = readAuthState()

      const { rerender } = render(
        <QuilttAuthProvider token="token-b">
          <Consumer />
        </QuilttAuthProvider>
      )
      mockSession = { token: 'replacement-token' }
      rerender(
        <QuilttAuthProvider token="token-b">
          <Consumer />
        </QuilttAuthProvider>
      )
      await act(async () => {
        onSkipped?.()
        resolveImport(false)
      })
      expect(seen.at(-1)).toEqual({ token: 'token-b', status: 'skipped' })

      mockSession = null
      rerender(
        <QuilttAuthProvider token="token-b">
          <Consumer />
        </QuilttAuthProvider>
      )
      await act(async () => {})

      expect(mockImportSession).toHaveBeenCalledTimes(2)
      expect(seen.at(-1)).toEqual({ token: 'token-b', status: 'validated' })
    })

    it('retries a skipped token when no other session took its place', async () => {
      let resolveImport!: (adopted: boolean) => void
      let onSkipped: (() => void) | undefined
      mockImportSession
        .mockImplementationOnce(
          (_token: string, options?: { onSkipped?: () => void }) =>
            new Promise<boolean>((resolve) => {
              onSkipped = options?.onSkipped
              resolveImport = resolve
            })
        )
        .mockResolvedValueOnce(true)
      const { seen, Consumer } = readAuthState()

      render(
        <QuilttAuthProvider token="token-b">
          <Consumer />
        </QuilttAuthProvider>
      )

      await act(async () => {
        onSkipped?.()
        resolveImport(false)
      })
      await act(async () => {})

      expect(mockImportSession).toHaveBeenCalledTimes(2)
      expect(seen.at(-1)).toEqual({ token: 'token-b', status: 'validated' })
    })

    it('keeps a committed token validated when a transition to another token suspends', async () => {
      // Mirrors `importSession`: a check its caller reports as no longer current resolves `false`
      // without adopting the token or reporting a skip.
      let resolveCheck!: () => void
      mockImportSession.mockImplementationOnce(
        (_token: string, options: { isCurrent: () => boolean }) =>
          new Promise<boolean>((resolve) => {
            resolveCheck = () => resolve(options.isCurrent())
          })
      )
      const { seen, Consumer } = readAuthState()
      const never = new Promise<never>(() => {})
      const SuspendFor = ({ token }: { token: string }) => {
        if (token === 'token-c') use(never)
        return null
      }
      let setToken!: (token: string) => void
      const App = () => {
        const [token, update] = useState('token-b')
        setToken = update
        return (
          <Suspense fallback={null}>
            <QuilttAuthProvider token={token}>
              <Consumer />
              <SuspendFor token={token} />
            </QuilttAuthProvider>
          </Suspense>
        )
      }

      render(<App />)
      await act(async () => {
        startTransition(() => setToken('token-c'))
      })
      await act(async () => {
        resolveCheck()
      })

      const committed = seen.filter((state) => state.token === 'token-b')
      expect(committed.at(-1)).toEqual({ token: 'token-b', status: 'validated' })
      expect(seen).not.toContainEqual({ token: 'token-b', status: 'rejected' })
    })

    it('restarts a check that a hidden Activity cancelled', async () => {
      mockImportSession.mockImplementationOnce(() => new Promise<boolean>(() => {}))
      const { seen, Consumer } = readAuthState()
      const tree = (mode: 'visible' | 'hidden') => (
        <Activity mode={mode}>
          <QuilttAuthProvider token="token-b">
            <Consumer />
          </QuilttAuthProvider>
        </Activity>
      )

      const { rerender } = render(tree('visible'))
      expect(mockImportSession).toHaveBeenCalledTimes(1)

      rerender(tree('hidden'))
      rerender(tree('visible'))
      await act(async () => {})

      expect(mockImportSession).toHaveBeenCalledTimes(2)
      expect(seen.at(-1)).toEqual({ token: 'token-b', status: 'validated' })
    })
  })

  it('resets apollo store when isDeepEqual indicates session changed', () => {
    vi.mocked(isDeepEqual).mockReturnValue(false)

    const { rerender } = render(
      <QuilttAuthProvider>
        <div>Test Child</div>
      </QuilttAuthProvider>
    )

    mockSession = { updated: true }
    rerender(
      <QuilttAuthProvider>
        <div>Test Child</div>
      </QuilttAuthProvider>
    )

    expect(vi.mocked(isDeepEqual)).toHaveBeenCalled()

    // Restore default behaviour for subsequent tests
    vi.mocked(isDeepEqual).mockReturnValue(true)
  })

  it('does not reset a client attached after mount when the read session is empty', () => {
    mockRestored = true
    mockSession = undefined

    const firstClient = new QuilttClient({
      customLinks: [TerminatingLink],
      cache: new InMemoryCache(),
      versionLink: createVersionLink('Test'),
    })
    const secondClient = new QuilttClient({
      customLinks: [TerminatingLink],
      cache: new InMemoryCache(),
      versionLink: createVersionLink('Test'),
    })

    const { rerender } = render(
      <QuilttAuthProvider graphqlClient={firstClient}>
        <div>Test Child</div>
      </QuilttAuthProvider>
    )

    rerender(
      <QuilttAuthProvider graphqlClient={secondClient}>
        <div>Test Child</div>
      </QuilttAuthProvider>
    )

    // A client built by the app after mount belongs to the session the app had then, so its cache is
    // left alone rather than reset against a session this provider never rendered.
    expect(secondClient.resetStore).not.toHaveBeenCalled()
  })

  it('builds a client with header links when headers are provided', () => {
    // The headers memo only takes the new value when it differs from the previous one.
    vi.mocked(isDeepEqual).mockReturnValue(false)

    headersLinkCalls.length = 0
    clientOptions.length = 0

    const { getByText } = render(
      <QuilttAuthProvider headers={{ 'X-Test': 'value' }}>
        <div>Test Child</div>
      </QuilttAuthProvider>
    )

    expect(getByText('Test Child')).toBeTruthy()

    // Rendering is not the assertion: the provider has to build a HeadersLink carrying the headers
    // *and* install it on the client it creates. Dropping either step would leave every request
    // going out without the header while this test still looked green.
    const link = headersLinkCalls[headersLinkCalls.length - 1]
    expect(link?.options).toEqual({ headers: { 'X-Test': 'value' } })
    expect(clientOptions[clientOptions.length - 1]?.customLinks).toEqual([link])

    vi.mocked(isDeepEqual).mockReturnValue(true)
  })

  it('records nothing for a client attached after mount while storage is unread', () => {
    mockRestored = false

    const firstClient = new QuilttClient({
      customLinks: [TerminatingLink],
      cache: new InMemoryCache(),
      versionLink: createVersionLink('Test'),
    })
    const secondClient = new QuilttClient({
      customLinks: [TerminatingLink],
      cache: new InMemoryCache(),
      versionLink: createVersionLink('Test'),
    })

    const { rerender, getByText } = render(
      <QuilttAuthProvider graphqlClient={firstClient}>
        <div>Test Child</div>
      </QuilttAuthProvider>
    )

    rerender(
      <QuilttAuthProvider graphqlClient={secondClient}>
        <div>Test Child</div>
      </QuilttAuthProvider>
    )

    expect(getByText('Test Child')).toBeTruthy()
    expect(secondClient.resetStore).not.toHaveBeenCalled()
  })

  it('ignores a store reset that the cancelled queries reject', async () => {
    mockRestored = true
    vi.mocked(isDeepEqual).mockReturnValue(false)

    const client = new QuilttClient({
      customLinks: [TerminatingLink],
      cache: new InMemoryCache(),
      versionLink: createVersionLink('Test'),
    })
    vi.mocked(client.resetStore).mockRejectedValue(new Error('cancelled by resetStore'))

    const { rerender, getByText } = render(
      <QuilttAuthProvider graphqlClient={client}>
        <div>Test Child</div>
      </QuilttAuthProvider>
    )

    mockSession = { updated: true }
    rerender(
      <QuilttAuthProvider graphqlClient={client}>
        <div>Test Child</div>
      </QuilttAuthProvider>
    )

    expect(client.resetStore).toHaveBeenCalled()
    // The rejection is expected (in-flight queries are cancelled) and must not escape.
    await act(async () => {
      await Promise.resolve()
    })

    expect(getByText('Test Child')).toBeTruthy()

    vi.mocked(isDeepEqual).mockReturnValue(true)
  })
})
