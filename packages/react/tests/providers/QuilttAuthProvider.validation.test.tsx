import { useContext } from 'react'

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, render } from '@testing-library/react'

import {
  createVersionLink,
  GlobalStorage,
  InMemoryCache,
  QuilttClient,
  SESSION_STORAGE_KEY,
} from '@quiltt/core'

import type { QuilttAuthStateContextValue } from '@/contexts/QuilttAuthState'
import { QuilttAuthState } from '@/contexts/QuilttAuthState'
import { QuilttAuthProvider } from '@/providers/QuilttAuthProvider'

// Real useSession, useImportSession, and GlobalStorage: the race under test is which token
// reaches the session slot when two provider checks answer out of order. Only the network
// seam (`AuthAPI.ping`) is mocked, so each check can settle on command.
const ping = vi.hoisted(() => vi.fn())

vi.mock('@quiltt/core', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@quiltt/core')>()

  class MockAuthAPI {
    clientId?: string
    customHeaders?: Record<string, string>
    sdkAgent = 'test'
    ping = ping
  }

  return { ...actual, AuthAPI: MockAuthAPI }
})

const createToken = (label: string) => {
  const now = Math.floor(Date.now() / 1000)
  const payload = {
    exp: now + 3600,
    iat: now,
    iss: 'issuer',
    sub: label,
    rol: 'manager',
    nbf: now,
    aud: 'audience',
    jti: label,
    cid: 'client-id',
    oid: 'org-id',
    eid: 'entity-id',
    aid: 'app-id',
    ver: 1,
  }
  const encode = (value: unknown) =>
    btoa(JSON.stringify(value)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')

  return `${encode({ alg: 'HS256', typ: 'JWT' })}.${encode(payload)}.signature-${label}`
}

const readAuthState = () => {
  const seen: QuilttAuthStateContextValue[] = []
  const Consumer = () => {
    seen.push(useContext(QuilttAuthState))
    return null
  }
  return { seen, Consumer }
}

describe('QuilttAuthProvider provider token validation', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    GlobalStorage.set(SESSION_STORAGE_KEY, null)
  })

  afterEach(() => {
    GlobalStorage.set(SESSION_STORAGE_KEY, null)
  })

  it('does not adopt a superseded token while the next token validates', async () => {
    const tokenA = createToken('a')
    const tokenB = createToken('b')
    const pending = new Map<string, (status: number) => void>()
    ping.mockImplementation(
      (token: string) =>
        new Promise((resolve) => {
          pending.set(token, (status) => resolve({ status }))
        })
    )
    const { seen, Consumer } = readAuthState()
    const client = new QuilttClient({
      cache: new InMemoryCache(),
      versionLink: createVersionLink('test'),
    })

    const { rerender } = render(
      <QuilttAuthProvider graphqlClient={client} token={tokenA}>
        <Consumer />
      </QuilttAuthProvider>
    )
    expect(seen.at(-1)).toEqual({ token: tokenA, status: 'pending' })

    rerender(
      <QuilttAuthProvider graphqlClient={client} token={tokenB}>
        <Consumer />
      </QuilttAuthProvider>
    )
    expect(seen.at(-1)).toEqual({ token: tokenB, status: 'pending' })

    // A answered after B's check started; A must not be written to the session slot.
    await act(async () => {
      pending.get(tokenA)?.(200)
    })
    expect(GlobalStorage.get(SESSION_STORAGE_KEY)).toBeNull()
    expect(seen.at(-1)).toEqual({ token: tokenB, status: 'pending' })

    await act(async () => {
      pending.get(tokenB)?.(200)
    })
    expect(GlobalStorage.get(SESSION_STORAGE_KEY)).toBe(tokenB)
    expect(seen.at(-1)).toEqual({ token: tokenB, status: 'validated' })
  })
})
