import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, renderHook } from '@testing-library/react'

import type { AuthAPI, Maybe, QuilttJWT } from '@quiltt/core'
import {
  GlobalStorage,
  JsonWebTokenParse,
  markSessionCleared,
  SESSION_STORAGE_KEY,
} from '@quiltt/core'

import { useImportSession } from '@/hooks/session/useImportSession'
import type { SetSession } from '@/hooks/useSession'
import { useSession } from '@/hooks/useSession'

// Mock the JsonWebTokenParse function
vi.mock('@quiltt/core', async () => {
  const actual = await vi.importActual('@quiltt/core')
  return {
    ...actual,
    JsonWebTokenParse: vi.fn(),
  }
})

// Helper to create mock AuthAPI
const createMockAuthAPI = () => ({
  authenticate: vi.fn(),
  ping: vi.fn(),
  identify: vi.fn(),
  revoke: vi.fn(),
  clientId: 'test-client-id',
})

// Helper to create test JWT
const createTestJWT = (overrides?: Partial<QuilttJWT>): QuilttJWT => ({
  token: 'test.jwt.token',
  claims: {
    exp: Math.floor(Date.now() / 1000) + 3600,
    iat: Math.floor(Date.now() / 1000),
    nbf: Math.floor(Date.now() / 1000),
    iss: 'issuer',
    sub: 'subject',
    aud: 'audience',
    jti: 'jwt-id',
    rol: 'manager',
    cid: 'client-id',
    oid: 'org-id',
    eid: 'environment-id',
    aid: 'app-id',
    ver: 1,
  },
  ...overrides,
})

describe('useImportSession', () => {
  let mockAuth: ReturnType<typeof createMockAuthAPI>
  let mockSetSession: SetSession

  beforeEach(() => {
    vi.clearAllMocks()
    mockAuth = createMockAuthAPI()
    // Writes the slot the controller reads back, and records a clear, the way the real setter does.
    const store = (next: unknown) => {
      const value =
        typeof next === 'function'
          ? (next as (previous: unknown) => string | null)(GlobalStorage.get(SESSION_STORAGE_KEY))
          : (next as string | null)

      if (!value) markSessionCleared(SESSION_STORAGE_KEY)
      GlobalStorage.set(SESSION_STORAGE_KEY, value)
    }

    // Tagged the way `useSession`'s setter is, so the import can read back the slot it writes.
    mockSetSession = Object.assign(vi.fn(store), {
      storageKey: SESSION_STORAGE_KEY,
    }) as unknown as SetSession
  })

  describe('with no token provided', () => {
    it('returns false when no current session exists', async () => {
      const { result } = renderHook(() =>
        useImportSession(mockAuth as unknown as AuthAPI, undefined, mockSetSession)
      )

      const imported = await act(async () => {
        return await result.current('')
      })

      expect(imported).toBe(false)
      expect(mockSetSession).not.toHaveBeenCalled()
    })

    it('returns true when current session exists', async () => {
      const currentSession = createTestJWT()

      const { result } = renderHook(() =>
        useImportSession(mockAuth as unknown as AuthAPI, currentSession, mockSetSession)
      )

      const imported = await act(async () => {
        return await result.current('')
      })

      expect(imported).toBe(true)
      expect(mockSetSession).not.toHaveBeenCalled()
    })
  })

  describe('with token already imported via explicit import', () => {
    it('returns true without making API calls on repeat import', async () => {
      const testJWT = createTestJWT()
      vi.mocked(JsonWebTokenParse).mockReturnValue(testJWT)
      mockAuth.ping.mockResolvedValue({ status: 200, data: { token: testJWT.token } })

      // Use a session ref that we update to simulate setSession
      let currentSession: QuilttJWT | undefined
      const captureSetSession = vi.fn((token: unknown) => {
        // `adopt` reads the slot back, so the stand-in has to store what it is given.
        GlobalStorage.set(SESSION_STORAGE_KEY, token as string | null)
        if (token) currentSession = testJWT
      }) as unknown as SetSession

      const { result, rerender } = renderHook(
        ({ session }) =>
          useImportSession(mockAuth as unknown as AuthAPI, session, captureSetSession),
        { initialProps: { session: undefined as QuilttJWT | undefined } }
      )

      // First import — goes through ping
      await act(async () => {
        await result.current(testJWT.token)
      })
      expect(mockAuth.ping).toHaveBeenCalledTimes(1)

      // Simulate session being set after successful import
      rerender({ session: currentSession })

      // Second import with same token — should short-circuit
      mockAuth.ping.mockClear()
      const imported = await act(async () => result.current(testJWT.token))
      expect(imported).toBe(true)
      expect(mockAuth.ping).not.toHaveBeenCalled()
    })

    it('re-pings when session was cleared externally after successful import', async () => {
      const testJWT = createTestJWT()
      vi.mocked(JsonWebTokenParse).mockReturnValue(testJWT)
      mockAuth.ping.mockResolvedValue({ status: 200, data: { token: testJWT.token } })

      let currentSession: QuilttJWT | undefined
      const captureSetSession = vi.fn((token: unknown) => {
        if (token) currentSession = testJWT
        else currentSession = undefined
      }) as unknown as SetSession

      const { result, rerender } = renderHook(
        ({ session }) =>
          useImportSession(mockAuth as unknown as AuthAPI, session, captureSetSession),
        { initialProps: { session: undefined as QuilttJWT | undefined } }
      )

      // First import
      await act(async () => result.current(testJWT.token))
      rerender({ session: currentSession })

      // Session cleared externally (expiration timer)
      currentSession = undefined
      rerender({ session: undefined })

      // Re-import should go through ping again
      mockAuth.ping.mockClear()
      await act(async () => result.current(testJWT.token))
      expect(mockAuth.ping).toHaveBeenCalledTimes(1)
    })
  })

  describe('with token matching storage-restored session (not explicitly imported)', () => {
    it('calls ping even though session already has the same token', async () => {
      const testToken = 'test.jwt.token'
      // Session was restored from localStorage — same token, but never went through importSession
      const storedSession = createTestJWT({ token: testToken })

      vi.mocked(JsonWebTokenParse).mockReturnValue(storedSession)
      mockAuth.ping.mockResolvedValue({ status: 200, data: { token: testToken } })

      const { result } = renderHook(() =>
        useImportSession(mockAuth as unknown as AuthAPI, storedSession, mockSetSession)
      )

      const imported = await act(async () => result.current(testToken))

      expect(imported).toBe(true)
      // Must hit the server — cannot trust a storage-restored token without validation
      expect(mockAuth.ping).toHaveBeenCalledWith(testToken)
    })
  })

  describe('with invalid JWT', () => {
    it('returns false when token is not a valid JWT', async () => {
      vi.mocked(JsonWebTokenParse).mockReturnValue(null)

      const { result } = renderHook(() =>
        useImportSession(mockAuth as unknown as AuthAPI, undefined, mockSetSession)
      )

      const imported = await act(async () => {
        return await result.current('invalid-token')
      })

      expect(imported).toBe(false)
      expect(mockAuth.ping).not.toHaveBeenCalled()
      expect(mockSetSession).not.toHaveBeenCalled()
    })
  })

  describe('with environment validation', () => {
    it('returns false when token environment does not match', async () => {
      const testJWT = createTestJWT()
      testJWT.claims.eid = 'different-environment'

      vi.mocked(JsonWebTokenParse).mockReturnValue(testJWT)

      const { result } = renderHook(() =>
        useImportSession(
          mockAuth as unknown as AuthAPI,
          undefined,
          mockSetSession,
          'expected-environment'
        )
      )

      const imported = await act(async () => {
        return await result.current('test.jwt.token')
      })

      expect(imported).toBe(false)
      expect(mockAuth.ping).not.toHaveBeenCalled()
      expect(mockSetSession).not.toHaveBeenCalled()
    })

    it('continues when token environment matches', async () => {
      const testJWT = createTestJWT()
      testJWT.claims.eid = 'expected-environment'

      vi.mocked(JsonWebTokenParse).mockReturnValue(testJWT)
      mockAuth.ping.mockResolvedValue({ status: 200, data: { token: testJWT.token } })

      const { result } = renderHook(() =>
        useImportSession(
          mockAuth as unknown as AuthAPI,
          undefined,
          mockSetSession,
          'expected-environment'
        )
      )

      const imported = await act(async () => {
        return await result.current(testJWT.token)
      })

      expect(imported).toBe(true)
      expect(mockAuth.ping).toHaveBeenCalledWith(testJWT.token)
      expect(mockSetSession).toHaveBeenCalledWith(testJWT.token)
    })

    it('skips environment validation when environmentId is not provided', async () => {
      const testJWT = createTestJWT()
      testJWT.claims.eid = 'any-environment'

      vi.mocked(JsonWebTokenParse).mockReturnValue(testJWT)
      mockAuth.ping.mockResolvedValue({ status: 200, data: { token: testJWT.token } })

      const { result } = renderHook(() =>
        useImportSession(mockAuth as unknown as AuthAPI, undefined, mockSetSession)
      )

      const imported = await act(async () => {
        return await result.current(testJWT.token)
      })

      expect(imported).toBe(true)
      expect(mockAuth.ping).toHaveBeenCalledWith(testJWT.token)
      expect(mockSetSession).toHaveBeenCalledWith(testJWT.token)
    })
  })

  describe('with active token (200)', () => {
    it('imports token and sets session', async () => {
      const testJWT = createTestJWT()

      vi.mocked(JsonWebTokenParse).mockReturnValue(testJWT)
      mockAuth.ping.mockResolvedValue({ status: 200, data: { token: testJWT.token } })

      const { result } = renderHook(() =>
        useImportSession(mockAuth as unknown as AuthAPI, undefined, mockSetSession)
      )

      const imported = await act(async () => {
        return await result.current(testJWT.token)
      })

      expect(imported).toBe(true)
      expect(mockAuth.ping).toHaveBeenCalledWith(testJWT.token)
      expect(mockSetSession).toHaveBeenCalledWith(testJWT.token)
    })
  })

  describe('with an untagged setter', () => {
    // Without a controller the hook builds one from the setter, bound to the default slot; `adopt`
    // therefore reads the default slot and writes through the caller's setter itself.
    beforeEach(() => {
      GlobalStorage.set(SESSION_STORAGE_KEY, null)
    })

    afterEach(() => {
      GlobalStorage.set(SESSION_STORAGE_KEY, null)
    })

    it('calls the setter exactly once for a fresh import', async () => {
      const testJWT = createTestJWT()

      vi.mocked(JsonWebTokenParse).mockReturnValue(testJWT)
      mockAuth.ping.mockResolvedValue({ status: 200, data: { token: testJWT.token } })

      const { result } = renderHook(() =>
        useImportSession(mockAuth as unknown as AuthAPI, undefined, mockSetSession)
      )

      const imported = await act(async () => result.current(testJWT.token))

      expect(imported).toBe(true)
      // `adopt` already wrote through this setter — a second call would fire it twice, and a caller
      // that wraps its setter to announce a sign-in would announce the same session twice.
      expect(mockSetSession).toHaveBeenCalledTimes(1)
      expect(mockSetSession).toHaveBeenCalledWith(testJWT.token)
    })
  })

  describe('with a setter that writes its own state', () => {
    it('reports the token as imported', async () => {
      const testJWT = createTestJWT({ token: 'own.state.jwt.token' })
      vi.mocked(JsonWebTokenParse).mockReturnValue(testJWT)
      mockAuth.ping.mockResolvedValue({ status: 200, data: { token: testJWT.token } })

      // The four-argument form with a caller's own setter — a `useState`, say. It writes state this
      // hook cannot read, so the shared slot stays empty and reading it back would report the caller's
      // successful sign-in as a failure.
      let state: string | null = null
      const setOwnSession = ((next: string | null) => {
        state = next
      }) as unknown as SetSession

      const { result } = renderHook(() =>
        useImportSession(mockAuth as unknown as AuthAPI, undefined, setOwnSession)
      )

      const imported = await act(async () => result.current(testJWT.token))

      expect(imported).toBe(true)
      expect(state).toBe(testJWT.token)
    })
  })

  describe('with inactive token (401)', () => {
    // Rejected tokens are latched at module scope, so 401 tests use distinct
    // tokens to stay independent of each other and of later tests.
    it('returns false without clearing an empty session', async () => {
      const testJWT = createTestJWT({ token: 'inactive.jwt.token' })
      GlobalStorage.set(SESSION_STORAGE_KEY, null)

      vi.mocked(JsonWebTokenParse).mockReturnValue(testJWT)
      mockAuth.ping.mockResolvedValue({ status: 401, data: {} })

      const { result } = renderHook(() =>
        useImportSession(mockAuth as unknown as AuthAPI, undefined, mockSetSession)
      )
      const onSkipped = vi.fn()

      const imported = await act(async () => {
        return await result.current(testJWT.token, { onSkipped })
      })

      expect(imported).toBe(false)
      expect(onSkipped).not.toHaveBeenCalled()
      expect(mockAuth.ping).toHaveBeenCalledWith(testJWT.token)
      // The rejected token was never stored, so there is no session to end. Clearing the empty slot
      // would still record a sign-out, which cancels an import that is waiting on another token.
      expect(mockSetSession).not.toHaveBeenCalled()
      expect(GlobalStorage.get(SESSION_STORAGE_KEY)).toBeNull()
    })

    it('clears the session the rejected token was', async () => {
      const testJWT = createTestJWT({ token: 'stored.inactive.jwt.token' })

      vi.mocked(JsonWebTokenParse).mockReturnValue(testJWT)
      mockAuth.ping.mockResolvedValue({ status: 401, data: {} })
      GlobalStorage.set(SESSION_STORAGE_KEY, testJWT.token)

      const { result } = renderHook(() =>
        useImportSession(mockAuth as unknown as AuthAPI, undefined, mockSetSession)
      )

      const imported = await act(async () => {
        return await result.current(testJWT.token)
      })

      expect(imported).toBe(false)
      expect(mockSetSession).toHaveBeenCalledWith(null)
      expect(GlobalStorage.get(SESSION_STORAGE_KEY)).toBeNull()
    })

    it('does not cancel an import of another token that is still validating', async () => {
      const saved = createTestJWT({ token: 'saved.dead.jwt.token' })
      const fresh = createTestJWT({ token: 'fresh.live.jwt.token' })

      vi.mocked(JsonWebTokenParse).mockImplementation((value) =>
        value === saved.token ? saved : fresh
      )

      // The saved token is checked first; a fresh one arrives before that check finishes.
      let answerSaved: (value: { status: number }) => void = () => {}
      let answerFresh: (value: { status: number; data: { token: string } }) => void = () => {}
      mockAuth.ping.mockImplementation(
        (pinged: string) =>
          new Promise((resolve) => {
            if (pinged === saved.token) answerSaved = resolve
            else answerFresh = resolve
          })
      )

      const { result } = renderHook(() =>
        useImportSession(mockAuth as unknown as AuthAPI, undefined, mockSetSession)
      )

      const savedImport = result.current(saved.token)
      const freshImport = result.current(fresh.token)

      // The saved token comes back rejected while the fresh import is still waiting for its answer.
      await act(async () => {
        answerSaved({ status: 401 })
        expect(await savedImport).toBe(false)
      })

      const freshImported = await act(async () => {
        answerFresh({ status: 200, data: { token: fresh.token } })
        return freshImport
      })

      // Rejecting a token that was never stored says nothing about the token being signed in with.
      expect(freshImported).toBe(true)
      expect(GlobalStorage.get(SESSION_STORAGE_KEY)).toBe(fresh.token)
    })

    it('does not adopt a token another import of it had rejected', async () => {
      const testJWT = createTestJWT({ token: 'rejected.while.in.flight.jwt.token' })
      // Nothing stored, so the rejection has no clear to record and the only thing that can stop the
      // second answer from being adopted is the token's own rejection.
      GlobalStorage.set(SESSION_STORAGE_KEY, null)

      vi.mocked(JsonWebTokenParse).mockReturnValue(testJWT)
      let reject: (value: { status: number }) => void = () => {}
      let answer: (value: { status: number; data?: { token: string } }) => void = () => {}

      mockAuth.ping.mockImplementation(() =>
        // The first request is rejected, the second one — started before the answer arrived —
        // succeeds. The server has already said the token is dead.
        mockAuth.ping.mock.calls.length === 1
          ? new Promise((resolve) => {
              reject = resolve
            })
          : new Promise((resolve) => {
              answer = resolve
            })
      )

      const { result } = renderHook(() =>
        useImportSession(mockAuth as unknown as AuthAPI, undefined, mockSetSession)
      )

      const first = result.current(testJWT.token)
      const second = result.current(testJWT.token)

      await act(async () => {
        reject({ status: 401 })
        expect(await first).toBe(false)
      })

      // The rejection ended no session here: there was none to end.
      expect(mockSetSession).not.toHaveBeenCalled()

      const secondImported = await act(async () => {
        answer({ status: 200, data: { token: testJWT.token } })
        return second
      })

      expect(secondImported).toBe(false)
      expect(GlobalStorage.get(SESSION_STORAGE_KEY)).toBeNull()
    })

    it('does not clear a session that signed in during the ping', async () => {
      const testJWT = createTestJWT({ token: 'superseded.jwt.token' })

      vi.mocked(JsonWebTokenParse).mockReturnValue(testJWT)
      mockAuth.ping.mockImplementation(async () => {
        // Another tab, or the app itself, signs in while this request is in flight
        GlobalStorage.set(SESSION_STORAGE_KEY, 'header.newer-user.signature')
        return { status: 401, data: {} }
      })

      const { result } = renderHook(() =>
        useImportSession(mockAuth as unknown as AuthAPI, undefined, mockSetSession)
      )

      const imported = await act(async () => result.current(testJWT.token))

      // The rejection is about the token that was pinged, which is no longer the one in place.
      expect(imported).toBe(false)
      expect(mockSetSession).not.toHaveBeenCalled()
      expect(GlobalStorage.get(SESSION_STORAGE_KEY)).toBe('header.newer-user.signature')
    })

    it('does not re-ping a token the server rejected with 401', async () => {
      const testJWT = createTestJWT({ token: 'latched.jwt.token' })

      vi.mocked(JsonWebTokenParse).mockReturnValue(testJWT)
      mockAuth.ping.mockResolvedValue({ status: 401, data: {} })

      const { result } = renderHook(() =>
        useImportSession(mockAuth as unknown as AuthAPI, undefined, mockSetSession)
      )

      await act(async () => {
        expect(await result.current(testJWT.token)).toBe(false)
      })

      mockAuth.ping.mockClear()

      // A provider remount or expiry effect re-importing the same dead token
      // must not hit the network again.
      await act(async () => {
        expect(await result.current(testJWT.token)).toBe(false)
      })

      expect(mockAuth.ping).not.toHaveBeenCalled()
    })

    it('does not re-ping a rejected token after unmount and remount', async () => {
      const testJWT = createTestJWT({ token: 'remount.jwt.token' })

      vi.mocked(JsonWebTokenParse).mockReturnValue(testJWT)
      mockAuth.ping.mockResolvedValue({ status: 401, data: {} })

      const first = renderHook(() =>
        useImportSession(mockAuth as unknown as AuthAPI, undefined, mockSetSession)
      )

      await act(async () => {
        expect(await first.result.current(testJWT.token)).toBe(false)
      })
      expect(mockAuth.ping).toHaveBeenCalledTimes(1)
      first.unmount()

      mockAuth.ping.mockClear()

      // A remounted provider builds a fresh hook; the latch must outlive it.
      const second = renderHook(() =>
        useImportSession(mockAuth as unknown as AuthAPI, undefined, mockSetSession)
      )

      await act(async () => {
        expect(await second.result.current(testJWT.token)).toBe(false)
      })

      expect(mockAuth.ping).not.toHaveBeenCalled()
      second.unmount()
    })
  })

  describe('with unexpected status codes', () => {
    it('throws error for unexpected response status', async () => {
      const testJWT = createTestJWT()

      vi.mocked(JsonWebTokenParse).mockReturnValue(testJWT)
      mockAuth.ping.mockResolvedValue({ status: 500, data: {} })

      const { result } = renderHook(() =>
        useImportSession(mockAuth as unknown as AuthAPI, undefined, mockSetSession)
      )

      await expect(
        act(async () => {
          await result.current(testJWT.token)
        })
      ).rejects.toThrow('AuthAPI.ping: Unexpected response status 500')

      expect(mockSetSession).not.toHaveBeenCalled()
    })
  })

  describe('memoization', () => {
    it('returns stable function reference when dependencies do not change', () => {
      const { result, rerender } = renderHook(() =>
        useImportSession(mockAuth as unknown as AuthAPI, undefined, mockSetSession)
      )

      const firstReference = result.current

      rerender()

      expect(result.current).toBe(firstReference)
    })

    it('returns new function reference when auth changes', () => {
      const { result, rerender } = renderHook(
        ({ auth }) => useImportSession(auth as unknown as AuthAPI, undefined, mockSetSession),
        { initialProps: { auth: mockAuth } }
      )

      const firstReference = result.current

      const newMockAuth = createMockAuthAPI()
      rerender({ auth: newMockAuth })

      expect(result.current).not.toBe(firstReference)
    })

    it('returns new function reference when session changes', () => {
      const session1 = createTestJWT({ token: 'token1' })
      const session2 = createTestJWT({ token: 'token2' })

      const { result, rerender } = renderHook(
        ({ session }) => useImportSession(mockAuth as unknown as AuthAPI, session, mockSetSession),
        { initialProps: { session: session1 } }
      )

      const firstReference = result.current

      rerender({ session: session2 })

      expect(result.current).not.toBe(firstReference)
    })

    it('returns new function reference when setSession changes', () => {
      const { result, rerender } = renderHook(
        ({ setSession }) => useImportSession(mockAuth as unknown as AuthAPI, undefined, setSession),
        { initialProps: { setSession: mockSetSession } }
      )

      const firstReference = result.current

      const newSetSession = vi.fn()
      rerender({ setSession: newSetSession })

      expect(result.current).not.toBe(firstReference)
    })

    it('returns new function reference when environmentId changes', () => {
      const { result, rerender } = renderHook(
        ({ environmentId }) =>
          useImportSession(
            mockAuth as unknown as AuthAPI,
            undefined,
            mockSetSession,
            environmentId
          ),
        { initialProps: { environmentId: 'env1' } }
      )

      const firstReference = result.current

      rerender({ environmentId: 'env2' })

      expect(result.current).not.toBe(firstReference)
    })
  })

  describe('edge cases', () => {
    it('handles null session correctly', async () => {
      const { result } = renderHook(() =>
        useImportSession(mockAuth as unknown as AuthAPI, null, mockSetSession)
      )

      const imported = await act(async () => {
        return await result.current('')
      })

      expect(imported).toBe(false)
    })

    it('handles session with null token', async () => {
      const testJWT = createTestJWT()
      vi.mocked(JsonWebTokenParse).mockReturnValue(testJWT)
      mockAuth.ping.mockResolvedValue({ status: 200, data: { token: testJWT.token } })

      const { result } = renderHook(() =>
        useImportSession(mockAuth as unknown as AuthAPI, undefined, mockSetSession)
      )

      const imported = await act(async () => {
        return await result.current(testJWT.token)
      })

      expect(imported).toBe(true)
    })
  })

  describe('when the session changes while the token is being validated', () => {
    const oldToken = 'header.old-token.signature'
    const rotatedToken = 'header.rotated-token.signature'

    beforeEach(() => {
      GlobalStorage.set(SESSION_STORAGE_KEY, oldToken)
    })

    afterEach(() => {
      GlobalStorage.set(SESSION_STORAGE_KEY, null)
    })

    const renderImport = (session = createTestJWT({ token: oldToken })) =>
      renderHook(() => useImportSession(mockAuth as unknown as AuthAPI, session, mockSetSession))

    it('adopts the token when the session it was validated against is still stored', async () => {
      const rotated = createTestJWT({ token: rotatedToken })
      vi.mocked(JsonWebTokenParse).mockReturnValue(rotated)
      mockAuth.ping.mockResolvedValue({ status: 200, data: { token: rotatedToken } })

      const { result } = renderImport()

      const imported = await act(async () => result.current(rotatedToken))

      expect(imported).toBe(true)
      expect(mockSetSession).toHaveBeenCalledWith(rotatedToken)
    })

    it('does not adopt the token when the session was cleared during the ping', async () => {
      const rotated = createTestJWT({ token: rotatedToken })
      vi.mocked(JsonWebTokenParse).mockReturnValue(rotated)
      mockAuth.ping.mockImplementation(async () => {
        // The user signs out while this request is in flight
        GlobalStorage.set(SESSION_STORAGE_KEY, null)
        return { status: 200, data: { token: rotatedToken } }
      })

      const { result } = renderImport()
      const onSkipped = vi.fn()

      const imported = await act(async () => result.current(rotatedToken, { onSkipped }))

      expect(imported).toBe(false)
      expect(mockSetSession).not.toHaveBeenCalled()
      expect(GlobalStorage.get(SESSION_STORAGE_KEY)).toBeNull()
      expect(onSkipped).toHaveBeenCalledTimes(1)
    })

    it('does not adopt the token when a different session signed in during the ping', async () => {
      const rotated = createTestJWT({ token: rotatedToken })
      vi.mocked(JsonWebTokenParse).mockReturnValue(rotated)
      mockAuth.ping.mockImplementation(async () => {
        GlobalStorage.set(SESSION_STORAGE_KEY, 'header.other-user.signature')
        return { status: 200, data: { token: rotatedToken } }
      })

      const { result } = renderImport()
      const onSkipped = vi.fn()

      const imported = await act(async () => result.current(rotatedToken, { onSkipped }))

      expect(imported).toBe(false)
      expect(mockSetSession).not.toHaveBeenCalled()
      expect(onSkipped).toHaveBeenCalledTimes(1)
    })
  })

  describe('when the check is superseded', () => {
    it('does not adopt the token when isCurrent returns false', async () => {
      const testJWT = createTestJWT({ token: 'superseded.valid.jwt.token' })
      GlobalStorage.set(SESSION_STORAGE_KEY, null)
      vi.mocked(JsonWebTokenParse).mockReturnValue(testJWT)
      mockAuth.ping.mockResolvedValue({ status: 200, data: { token: testJWT.token } })
      const onSkipped = vi.fn()

      const { result } = renderHook(() =>
        useImportSession(mockAuth as unknown as AuthAPI, undefined, mockSetSession)
      )

      const imported = await act(async () =>
        result.current(testJWT.token, { isCurrent: () => false, onSkipped })
      )

      expect(imported).toBe(false)
      expect(mockSetSession).not.toHaveBeenCalled()
      expect(GlobalStorage.get(SESSION_STORAGE_KEY)).toBeNull()
      expect(onSkipped).not.toHaveBeenCalled()
    })

    it('does not clear the session or latch a rejection when isCurrent returns false', async () => {
      const testJWT = createTestJWT({ token: 'superseded.rejected.jwt.token' })
      GlobalStorage.set(SESSION_STORAGE_KEY, testJWT.token)
      vi.mocked(JsonWebTokenParse).mockReturnValue(testJWT)
      mockAuth.ping.mockResolvedValue({ status: 401, data: {} })

      const { result } = renderHook(() =>
        useImportSession(mockAuth as unknown as AuthAPI, undefined, mockSetSession)
      )

      const imported = await act(async () =>
        result.current(testJWT.token, { isCurrent: () => false })
      )

      expect(imported).toBe(false)
      expect(mockSetSession).not.toHaveBeenCalled()
      expect(GlobalStorage.get(SESSION_STORAGE_KEY)).toBe(testJWT.token)

      // The superseded 401 did not latch the token, so a later check asks the API again.
      mockAuth.ping.mockResolvedValue({ status: 200, data: { token: testJWT.token } })
      const importedLater = await act(async () => result.current(testJWT.token))

      expect(importedLater).toBe(true)
      expect(mockAuth.ping).toHaveBeenCalledTimes(2)
      GlobalStorage.set(SESSION_STORAGE_KEY, null)
    })
  })

  describe('when no session is stored', () => {
    const freshToken = 'header.fresh-login.signature'

    // Mirrors the real parser: absent tokens pass through unchanged, tokens parse.
    const parseLikeTheRealOne = (token: Maybe<string> | undefined) =>
      token ? createTestJWT({ token }) : token

    const renderSession = () =>
      renderHook(() => {
        const [session, setSession] = useSession()
        const importSession = useImportSession(mockAuth as unknown as AuthAPI, session, setSession)
        return { importSession, setSession }
      })

    beforeEach(() => {
      vi.mocked(JsonWebTokenParse).mockImplementation(parseLikeTheRealOne as never)
      GlobalStorage.set(SESSION_STORAGE_KEY, null)
    })

    afterEach(() => {
      GlobalStorage.set(SESSION_STORAGE_KEY, null)
    })

    it('adopts the token when nothing signs out during the ping', async () => {
      mockAuth.ping.mockResolvedValue({ status: 200, data: { token: freshToken } })

      const { result } = renderSession()

      const imported = await act(async () => result.current.importSession(freshToken))

      expect(imported).toBe(true)
      expect(GlobalStorage.get(SESSION_STORAGE_KEY)).toBe(freshToken)
    })

    it('does not adopt the token when the session is cleared during the ping', async () => {
      const { result } = renderSession()
      mockAuth.ping.mockImplementation(async () => {
        // The caller signs out while the request is in flight. Nothing was stored to begin with,
        // so storage ends up looking exactly as it did — only the recorded clear shows the
        // sign-out, and it has to cancel the import.
        result.current.setSession(null)
        return { status: 200, data: { token: freshToken } }
      })

      const imported = await act(async () => result.current.importSession(freshToken))

      expect(imported).toBe(false)
      expect(GlobalStorage.get(SESSION_STORAGE_KEY)).toBeNull()
    })

    it('reports success for overlapping imports of the same token', async () => {
      mockAuth.ping.mockResolvedValue({ status: 200, data: { token: freshToken } })

      const { result } = renderSession()

      const [first, second] = await act(async () =>
        Promise.all([
          result.current.importSession(freshToken),
          result.current.importSession(freshToken),
        ])
      )

      expect(first).toBe(true)
      expect(second).toBe(true)
      expect(GlobalStorage.get(SESSION_STORAGE_KEY)).toBe(freshToken)
    })

    it('lets the first overlapping import of a different token win', async () => {
      const otherToken = 'header.other-login.signature'
      // First call answers immediately, the second only after the first has already stored its
      // token. The second import asked for a session that is no longer the active one, so it must
      // report failure rather than overwrite it or claim success.
      mockAuth.ping.mockImplementation(async (token: string) => {
        if (token === otherToken) {
          await new Promise((resolve) => setTimeout(resolve, 0))
        }
        return { status: 200, data: { token } }
      })

      const { result } = renderSession()

      const [first, second] = await act(async () =>
        Promise.all([
          result.current.importSession(freshToken),
          result.current.importSession(otherToken),
        ])
      )

      expect(first).toBe(true)
      expect(second).toBe(false)
      expect(GlobalStorage.get(SESSION_STORAGE_KEY)).toBe(freshToken)
    })

    it('imports into the session slot it is given', async () => {
      const customKey = 'other-session'
      // The default slot already holds the token; the custom slot is empty. The import has to
      // populate the slot its setter writes, not report success on the strength of the other one.
      GlobalStorage.set(SESSION_STORAGE_KEY, freshToken)
      GlobalStorage.set(customKey, null)
      mockAuth.ping.mockResolvedValue({ status: 200, data: { token: freshToken } })

      const { result } = renderHook(() => {
        const [session, setSession, controller] = useSession(customKey)
        const importSession = useImportSession(
          mockAuth as unknown as AuthAPI,
          session,
          setSession,
          undefined,
          controller
        )
        return { importSession }
      })

      const imported = await act(async () => result.current.importSession(freshToken))

      expect(imported).toBe(true)
      expect(GlobalStorage.get(customKey)).toBe(freshToken)
    })

    it('populates a custom slot even when no controller is passed', async () => {
      const customKey = 'other-session-no-controller'
      // The four-argument form has no controller, so it builds one from the setter; either way the
      // custom slot has to end up holding the token, because that is the session the caller imports.
      GlobalStorage.set(SESSION_STORAGE_KEY, freshToken)
      GlobalStorage.set(customKey, null)
      mockAuth.ping.mockResolvedValue({ status: 200, data: { token: freshToken } })

      const { result } = renderHook(() => {
        const [session, setSession] = useSession(customKey)
        return {
          importSession: useImportSession(mockAuth as unknown as AuthAPI, session, setSession),
        }
      })

      const imported = await act(async () => result.current.importSession(freshToken))

      expect(imported).toBe(true)
      expect(GlobalStorage.get(customKey)).toBe(freshToken)
    })

    it('does not resurrect a session cleared on its own slot during the ping', async () => {
      const customKey = 'other-session-cleared-during-ping'
      GlobalStorage.set(customKey, null)

      const { result } = renderHook(() => {
        const [session, setSession] = useSession(customKey)
        return {
          importSession: useImportSession(mockAuth as unknown as AuthAPI, session, setSession),
          setSession,
        }
      })

      // The caller signs out of the slot its own setter writes while the request is in flight. Only a
      // fallback controller bound to that slot sees it, and the late response must not undo it.
      mockAuth.ping.mockImplementation(async () => {
        result.current.setSession(null)
        return { status: 200, data: { token: freshToken } }
      })

      const imported = await act(async () => result.current.importSession(freshToken))

      expect(imported).toBe(false)
      expect(GlobalStorage.get(customKey)).toBeNull()
    })

    it('is not cancelled by a clear of a different session', async () => {
      const { result } = renderSession()
      // An app can hold more than one session; clearing that one is not a sign-out from this one.
      const { result: otherSession } = renderHook(() => useSession('other-session'))
      mockAuth.ping.mockImplementation(async () => {
        otherSession.current[1](null)
        return { status: 200, data: { token: freshToken } }
      })

      const imported = await act(async () => result.current.importSession(freshToken))

      expect(imported).toBe(true)
      expect(GlobalStorage.get(SESSION_STORAGE_KEY)).toBe(freshToken)
    })
  })

  describe('with a setter this hook cannot read back', () => {
    it('tells the setter to clear when the token is rejected', async () => {
      const testJWT = createTestJWT({ token: 'unreadable.setter.inactive.jwt.token' })

      vi.mocked(JsonWebTokenParse).mockReturnValue(testJWT)
      mockAuth.ping.mockResolvedValue({ status: 401, data: {} })

      const plainSetSession = vi.fn()
      const { result } = renderHook(() =>
        useImportSession(
          mockAuth as unknown as AuthAPI,
          undefined,
          plainSetSession as unknown as SetSession
        )
      )

      const imported = await act(async () => {
        return await result.current(testJWT.token)
      })

      expect(imported).toBe(false)
      expect(plainSetSession).toHaveBeenCalledWith(null)
    })
  })

  describe('rejected token latch', () => {
    it('caps the latch and drops the oldest rejected token once it is full', async () => {
      vi.mocked(JsonWebTokenParse).mockImplementation(
        (value) => createTestJWT({ token: value as string }) as never
      )
      mockAuth.ping.mockResolvedValue({ status: 401, data: {} })

      const { result } = renderHook(() =>
        useImportSession(mockAuth as unknown as AuthAPI, undefined, mockSetSession)
      )

      for (let index = 0; index < 101; index++) {
        await act(async () => {
          await result.current(`rejected-${index}.jwt.token`)
        })
      }

      expect(mockAuth.ping).toHaveBeenCalledTimes(101)

      // The newest rejection is still latched, so it is not pinged again.
      mockAuth.ping.mockClear()
      await act(async () => {
        await result.current('rejected-100.jwt.token')
      })
      expect(mockAuth.ping).not.toHaveBeenCalled()

      // The oldest rejection was evicted to keep the latch bounded, so it is pinged again.
      await act(async () => {
        await result.current('rejected-0.jwt.token')
      })
      expect(mockAuth.ping).toHaveBeenCalledWith('rejected-0.jwt.token')
    })
  })
})
