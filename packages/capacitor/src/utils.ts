import { getConnectorSDKErrorMessage } from '@quiltt/core'
import { resolveEncodedUrl } from '@quiltt/core/utils'

/**
 * Whether `value` is an http(s) URL.
 *
 * `Navigate` from the Connector carries the bank's OAuth URL, which the plugin
 * opens in the system browser. Restricting it to web URLs keeps a Connector
 * page from asking the app to open `tel:`, `sms:` or another app's scheme.
 *
 * @internal
 */
export const isWebUrl = (value: string): boolean => {
  try {
    const { protocol } = new URL(value)
    return protocol === 'https:' || protocol === 'http:'
  } catch {
    return false
  }
}

/**
 * Returns the decoded form of a URL the app supplied, or the trimmed value when it is
 * not a URL.
 *
 * @param value - An app launcher or OAuth callback URL, possibly percent-encoded.
 * @returns The value to pass to a URL builder or the Connector.
 * @internal
 */
export const normalizeUrlValue = (value: string): string => resolveEncodedUrl(value) ?? value.trim()

/**
 * Reads why an `ExitError` happened from a Connector message: either a
 * ready-made `error` object or a bare `errorCode`. Unknown codes pass through.
 *
 * @internal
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
