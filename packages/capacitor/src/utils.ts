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
