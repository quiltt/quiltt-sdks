import { describe, expect, it, vi } from 'vitest'

import type { Claims, JsonWebToken } from '@/auth'
import { JsonWebTokenParse, sessionExpiryMs } from '@/auth'

describe('JsonWebTokenParse', () => {
  it('parses a valid JWT token and returns a JsonWebToken object', () => {
    const validToken =
      'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJodHRwczovL2p3dC5kb21haW4uY29tIiwiaWF0IjoxNTE2MjM5MDIyLCJleHAiOjE1MTYyMzkwMjIsInN1YiI6IkpvaG4gRG9lIiwibmJmIjoxNTE2MjM5MDIyLCJpYXQiOjE1MTYyMzkwMjJ9.cAeRHO4gcvfhFn77dXTiJvjq1Pn5fuWi9RfBcmfWJDI'

    const result = JsonWebTokenParse(validToken)

    const expectedClaims = {
      // aud: 'https://jwt.domain.com',
      exp: 1516239022,
      iat: 1516239022,
      iss: 'https://jwt.domain.com',
      // jti: 'abc123',
      nbf: 1516239022,
      sub: 'John Doe',
    }

    const expected: JsonWebToken<{
      aud: string
      exp: number
      iat: number
      iss: string
      jti: string
      nbf: number
      sub: string
    }> = {
      token: validToken,
      claims: expectedClaims as unknown as Claims<typeof expectedClaims>,
    }

    expect(result).toMatchObject(expected)
  })

  it('returns undefined for undefined or null input', () => {
    const undefinedResult = JsonWebTokenParse(undefined)
    const nullResult = JsonWebTokenParse(null)

    expect(undefinedResult).toBeUndefined()
    expect(nullResult).toBeNull()
  })

  it('returns undefined for invalid JWT token input', () => {
    const invalidToken = 'invalid.token'
    const result = JsonWebTokenParse(invalidToken)

    expect(result).toBeUndefined()
  })

  it('logs an error for tokens that fail regex validation, without the token', () => {
    const consoleErrorSpy = vi.spyOn(console, 'error').mockImplementation(() => {})

    const invalidToken = 'invalid.token'
    const result = JsonWebTokenParse(invalidToken)

    expect(result).toBeUndefined()
    expect(consoleErrorSpy).toHaveBeenCalledWith('Invalid Session Token: not three JWT segments')
    expect(consoleErrorSpy.mock.calls.flat().join(' ')).not.toContain(invalidToken)

    consoleErrorSpy.mockRestore()
  })

  it('logs an error and returns undefined when payload fails JSON parsing', () => {
    const consoleErrorSpy = vi.spyOn(console, 'error').mockImplementation(() => {})

    // 'aW52YWxpZA' is valid base64 but decodes to 'invalid' which isn't valid JSON
    const tokenWithInvalidPayload = 'header.aW52YWxpZA.signature'

    const result = JsonWebTokenParse(tokenWithInvalidPayload)

    expect(result).toBeUndefined()
    expect(consoleErrorSpy).toHaveBeenCalledWith('Invalid Session Token: payload is not JSON')

    consoleErrorSpy.mockRestore()
  })

  it('logs an error and returns undefined when the payload is not base64', () => {
    const consoleErrorSpy = vi.spyOn(console, 'error').mockImplementation(() => {})

    // A single base64 character cannot be padded into a whole group, so decoding fails.
    const tokenWithUndecodablePayload = 'header.a.signature'

    const result = JsonWebTokenParse(tokenWithUndecodablePayload)

    expect(result).toBeUndefined()
    expect(consoleErrorSpy).toHaveBeenCalledWith('Invalid Session Token: payload is not base64url')

    consoleErrorSpy.mockRestore()
  })

  it('decodes a base64url payload written without padding', () => {
    // The payload holds characters a standard base64 alphabet would replace.
    const payload = Buffer.from('{"exp":1,"sub":"???"}').toString('base64url')
    const token = `header.${payload}.signature`

    const result = JsonWebTokenParse<{ exp: number; sub: string }>(token)

    expect(result?.claims).toMatchObject({ exp: 1, sub: '???' })
  })

  it.each([
    ['null', 'null'],
    ['an array', '[]'],
    ['a number', '42'],
    ['a string', '"text"'],
  ])('returns undefined when the payload is %s', (_label, payload) => {
    const consoleErrorSpy = vi.spyOn(console, 'error').mockImplementation(() => {})

    const token = `header.${Buffer.from(payload).toString('base64url')}.signature`

    expect(JsonWebTokenParse(token)).toBeUndefined()
    expect(consoleErrorSpy).toHaveBeenCalledWith(
      'Invalid Session Token: payload is not a JSON object'
    )

    consoleErrorSpy.mockRestore()
  })
})

describe('sessionExpiryMs', () => {
  it('reports a numeric exp as an instant in milliseconds', () => {
    expect(sessionExpiryMs({ token: 't', claims: { exp: 1_700_000_000 } as any })).toBe(
      1_700_000_000_000
    )
  })

  it('reports no instant when exp is missing or not a number', () => {
    expect(sessionExpiryMs({ token: 't', claims: {} as any })).toBeUndefined()
    expect(sessionExpiryMs({ token: 't', claims: { exp: '1700000000' } as any })).toBeUndefined()
  })
})
