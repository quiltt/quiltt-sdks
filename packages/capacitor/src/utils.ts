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
const exitErrorMessage = (code: string): string => {
  switch (code) {
    case 'feature_not_enabled':
      return 'The requested institution requires a feature that is not enabled.'
    case 'institution_unresolvable':
      return 'The requested institution could not be found.'
    case 'preflight_failed':
      return 'The Connector could not be reached.'
    case 'asset_load_failed':
      return 'A required Connector asset could not be loaded.'
    case 'webview_failed':
      return 'The Connector could not be displayed.'
    case 'startup_timeout':
      return 'The Connector did not finish loading.'
    default:
      return 'The Connector could not open the requested institution.'
  }
}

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
      : exitErrorMessage(code)

  return { code, message }
}
