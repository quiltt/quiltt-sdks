/**
 * Intercepts the SDK's session introspection requests during the prov
ider-token Maestro flow.
 *
 * The flow has to control which of two provider-token checks answers first
 * to reproduce a superseded check trying to write a stale session. It calls
 * `AuthAPI.ping` against the introspection endpoint, so the tokens below are
 * held here until the harness releases them. This module must load before
 * `@quiltt/react-native` (or anything that imports `@quiltt/core`): the REST
 * helper captures `fetch` when it is evaluated.
 */

const HEADER = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9'
const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_'

const base64Url = (value: string) => {
  let encoded = ''
  for (let i = 0; i < value.length; i += 3) {
    const b0 = value.charCodeAt(i)
    const b1 = i + 1 < value.length ? value.charCodeAt(i + 1) : 0
    const b2 = i + 2 < value.length ? value.charCodeAt(i + 2) : 0
    encoded += ALPHABET.charAt(b0 >> 2)
    encoded += ALPHABET.charAt(((b0 & 3) << 4) | (b1 >> 4))
    if (i + 1 < value.length) encoded += ALPHABET.charAt(((b1 & 15) << 2) | (b2 >> 6))
    if (i + 2 < value.length) encoded += ALPHABET.charAt(b2 & 63)
  }
  return encoded
}

// Expiry has to stay inside the timer range, or the session expiry timer fires immediately.
const makeToken = (label: string) => {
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
  return `${HEADER}.${base64Url(JSON.stringify(payload))}.signature-${label}`
}

export const TOKEN_A = makeToken('token-a')
export const TOKEN_B = makeToken('token-b')

export const providerTokenLabel = (token: string | undefined) =>
  token === TOKEN_A ? 'A' : token === TOKEN_B ? 'B' : token ? 'other' : 'none'

const pending = new Map<string, (response: Response) => void>()
const listeners = new Set<() => void>()
let installed = false

const notify = () => {
  for (const listener of listeners) listener()
}

export const subscribeProviderTokenPending = (listener: () => void) => {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

export const getPendingProviderTokenLabels = () => {
  const labels: string[] = []
  if (pending.has(TOKEN_A)) labels.push('A')
  if (pending.has(TOKEN_B)) labels.push('B')
  return labels.join(', ') || 'none'
}

const trackedToken = (init?: RequestInit): string | null => {
  if (!init?.headers) return null
  const authorization = new Headers(init.headers).get('Authorization')
  const token = authorization?.replace(/^Bearer\s+/i, '') ?? null
  return token === TOKEN_A || token === TOKEN_B ? token : null
}

// The SDK reads a response body with `text()` and parses it itself, so the stub answers both.
const introspectionResponse = (token: string): Response => {
  const body = JSON.stringify({ token })

  return {
    ok: true,
    status: 200,
    statusText: 'OK',
    headers: new Headers({ 'Content-Type': 'application/json' }),
    text: async () => body,
    json: async () => JSON.parse(body),
  } as unknown as Response
}

export const installProviderTokenFetchInterceptor = () => {
  if (installed || process.env.EXPO_PUBLIC_QUILTT_E2E !== 'true') return
  installed = true

  const originalFetch = globalThis.fetch
  globalThis.fetch = (input: RequestInfo | URL, init?: RequestInit) => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url
    if (url.includes('/v1/introspect/session_token')) {
      const token = trackedToken(init)
      if (token) {
        return new Promise<Response>((resolve) => {
          pending.set(token, resolve)
          notify()
        })
      }
    }
    return originalFetch.call(globalThis, input, init)
  }
}

export const releaseProviderTokenPing = (token: string) => {
  const resolve = pending.get(token)
  if (!resolve) return
  pending.delete(token)
  notify()
  resolve(introspectionResponse(token))
}

installProviderTokenFetchInterceptor()
