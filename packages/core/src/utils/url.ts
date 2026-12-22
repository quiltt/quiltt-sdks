// A readable scheme delimiter means the value is a complete URL rather than an encoded one.
const URL_SCHEME = /^[a-z][a-z0-9+.-]*:/i

/**
 * Whether a value starts with a readable URL scheme, such as `https:` or `myapp:`.
 *
 * @param value - The value to check.
 * @returns `true` when the value is a complete URL rather than an encoded one.
 * @internal
 */
export const hasUrlScheme = (value: string): boolean => URL_SCHEME.test(value)

/**
 * Removes whole layers of percent-encoding from a URL until its scheme is readable.
 *
 * @remarks
 * Shared by the SDK packages for OAuth, app launcher, and Navigate URLs; not part of
 * the public API. A URL whose scheme is already readable is returned unchanged. Its
 * escapes belong to its own components, such as a nested `redirect_uri` or an OAuth
 * `state`, and decoding them would move nested query parameters into the outer URL.
 *
 * @param value - A URL that may be percent-encoded one or more times.
 * @param maxDecodes - The most layers to remove. Defaults to 3.
 * @returns The URL, or `null` when no scheme appears within `maxDecodes` layers or an
 * escape sequence is malformed.
 * @internal
 */
export const resolveEncodedUrl = (value: string, maxDecodes = 3): string | null => {
  let current = value.trim()

  for (let decodes = 0; !hasUrlScheme(current); decodes++) {
    if (decodes === maxDecodes) return null

    let decoded: string
    try {
      decoded = decodeURIComponent(current).trim()
    } catch {
      return null
    }

    if (decoded === current) return null
    current = decoded
  }

  return current
}
