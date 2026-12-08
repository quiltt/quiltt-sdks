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
