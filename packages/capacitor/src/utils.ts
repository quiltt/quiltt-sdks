import { getConnectorSDKErrorMessage } from '@quiltt/core'

/**
 * Whether `value` is an http(s) URL.
 *
 * `Navigate` from the Connector carries the bank's OAuth URL, which the plugin
 * opens in the system browser. Restricting it to web URLs keeps a Connector
 * page from asking the app to open `tel:`, `sms:` or another app's scheme.
 */
export const isWebUrl = (value: string): boolean => {
  try {
    const { protocol } = new URL(value)
    return protocol === 'https:' || protocol === 'http:'
  } catch {
    return false
  }
}

// A readable scheme delimiter means the value is a complete URL rather than an encoded one.
const URL_SCHEME = /^[a-z][a-z0-9+.-]*:/i

/**
 * Removes whole layers of percent-encoding from a URL until its scheme is readable.
 *
 * @remarks
 * A URL whose scheme is already readable is returned unchanged. Its escapes belong to
 * its own components, such as a nested `redirect_uri` or an OAuth `state`, and
 * decoding them would move nested query parameters into the outer URL.
 *
 * @param value - A URL that may be percent-encoded one or more times.
 * @param maxDecodes - The most layers to remove. Defaults to 3.
 * @returns The URL, or `null` when no scheme appears within `maxDecodes` layers or an
 * escape sequence is malformed.
 */
export const resolveEncodedUrl = (value: string, maxDecodes = 3): string | null => {
  let current = value.trim()

  for (let decodes = 0; !URL_SCHEME.test(current); decodes++) {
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

/**
 * Returns the decoded form of a URL the app supplied, or the trimmed value when it is
 * not a URL.
 *
 * @param value - An app launcher or OAuth callback URL, possibly percent-encoded.
 * @returns The value to pass to a URL builder or the Connector.
 */
export const normalizeUrlValue = (value: string): string => resolveEncodedUrl(value) ?? value.trim()

/**
 * Reads why an `ExitError` happened from a Connector message: either a
 * ready-made `error` object or a bare `errorCode`. Unknown codes pass through.
 */
export const exitErrorFromMessage = (data: {
  error?: { code?: unknown; message?: unknown } | null
  errorCode?: unknown
}): { code: string; message: string } | undefined => {
  const code =
    typeof data.error?.code === 'string' && data.error.code
      ? data.error.code
      : typeof data.errorCode === 'string' && data.errorCode
        ? data.errorCode
        : undefined
  if (!code) return undefined

  const message =
    typeof data.error?.message === 'string' && data.error.message
      ? data.error.message
      : getConnectorSDKErrorMessage(code)

  return { code, message }
}
