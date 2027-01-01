import type { Maybe } from '../types'

export type RegisteredClaims = {
  iss: string // (issuer): Issuer of the JWT
  sub: string // (subject): Subject of the JWT (Person ID)
  aud: string // (audience): Recipient for which the JWT is intended
  exp: number // (expiration time): Time after which the JWT expires
  nbf: number // (not before time): Time before which the JWT must not be accepted for processing
  iat: number // (issued at time): Time at which the JWT was issued; can be used to determine age of the JWT
  jti: string // (JWT ID): Unique identifier; can be used to prevent the JWT from being replayed (allows a token to be used only once)
}

export type PrivateClaims = {
  oid: string // Organization ID
  eid: string // Environment ID
  cid: string // Client ID
  aid: string // Administrator ID
  ver: number // Session Token Version
  rol: 'basic' | 'core' | 'manager' | 'super-admin' // Administrator Role
}

export type Claims<T> = RegisteredClaims & T

export type JsonWebToken<T> = {
  token: string // Raw JWT Token
  claims: Claims<T>
}

export type QuilttJWT = JsonWebToken<PrivateClaims>

const MATCHER = /^(?:[\w-]+\.){2}[\w-]+$/

/**
 * Whether the value has the three-segment shape of a JWT.
 *
 * @param token - The raw value to check.
 * @returns `true` when the value has three dot-separated segments.
 *
 * @internal
 */
export const isJsonWebTokenShape = (token: string): boolean => MATCHER.test(token)

/**
 * The instant a parsed token's `exp` claim names, in milliseconds, or `undefined` when the token
 * carries no numeric `exp` for the SDK to compare.
 *
 * @remarks
 * The claim names a second. A token without a numeric `exp` has no deadline to enforce here —
 * the server ends the session — so callers schedule and compare only when this reports an instant.
 *
 * @param session - The parsed token to read the claim from.
 * @returns The expiry instant in epoch milliseconds, or `undefined` when there is none to compare.
 * @internal
 */
export const sessionExpiryMs = (session: JsonWebToken<unknown>): number | undefined =>
  typeof session.claims.exp === 'number' ? session.claims.exp * 1000 : undefined

/**
 * Decodes a base64url JWT segment for JSON parsing.
 */
const decodeSegment = (segment: string): string | undefined => {
  const base64 = segment.replace(/-/g, '+').replace(/_/g, '/')
  const padded = base64.padEnd(base64.length + ((4 - (base64.length % 4)) % 4), '=')

  try {
    return atob(padded)
  } catch {
    return undefined
  }
}

/**
 * Parses a session JWT into its token and claims, returning `undefined` when the token is invalid.
 *
 * @param token - The raw JWT to parse.
 * @returns The parsed JWT and typed claims, or `undefined` when parsing fails.
 */
export const JsonWebTokenParse = <T>(
  token: Maybe<string> | undefined
): Maybe<JsonWebToken<T>> | undefined => {
  if (typeof token === 'undefined' || token === null) return token

  // A session token is a credential, so the reason is reported without the value: it
  // must not reach a console, a log collector, or an error tracker.
  if (!MATCHER.test(token)) {
    console.error('Invalid Session Token: not three JWT segments')
    return
  }

  const [_header, payload, _signature] = token.split('.')

  const decoded = decodeSegment(payload)
  if (decoded === undefined) {
    console.error('Invalid Session Token: payload is not base64url')
    return
  }

  try {
    const claims = JSON.parse(decoded)

    // A payload that parses to anything but an object carries no claim, and a
    // `null` payload would throw on the first claim read.
    if (typeof claims !== 'object' || claims === null || Array.isArray(claims)) {
      console.error('Invalid Session Token: payload is not a JSON object')
      return
    }

    return { token, claims }
  } catch {
    // The parser's own message quotes the payload, which is part of the token.
    console.error('Invalid Session Token: payload is not JSON')
  }
}
