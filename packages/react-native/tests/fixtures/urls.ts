/**
 * Complete URLs whose own components carry percent-escapes. Decoding any of them as a
 * whole would change where it points.
 */
export const COMPLETE_URLS: Record<string, string> = {
  'a nested redirect_uri with its own query':
    'https://bank.example.com/oauth/authorize?client_id=quiltt&redirect_uri=https%3A%2F%2Faggregator.example.com%2Foauth%2Fcallback%3Fstep%3Dconsent%26member%3DMBR-1&scope=accounts+transactions&state=a%2Bb%3D%3D',
  'a redirect nested two levels deep':
    'https://bank.example.com/authorize?redirect_uri=https%3A%2F%2Faggregator.example.com%2Fcallback%3Freturn_to%3Dhttps%253A%252F%252Fapp.example.com%252Fdone%253Fstep%253D2',
  'an encoded and a literal fragment':
    'https://bank.example.com/authorize?redirect_uri=https%3A%2F%2Faggregator.example.com%2Fcb%23step%3D2#consent',
  'encoded UTF-8': 'https://bank.example.com/authorize?name=Jos%C3%A9&city=S%C3%A3o%20Paulo',
  'an encoded percent sign': 'https://bank.example.com/offer?discount=50%25&note=100%25%20sure',
  'lowercase escapes':
    'https://bank.example.com/authorize?redirect_uri=https%3a%2f%2faggregator.example.com%2fcb%3fstep%3d2',
  'a port and no query': 'https://bank.example.com:8443/login',
  'a custom scheme': 'myapp://oauth/callback?next=%2Fhome%3Ftab%3Daccounts%26step%3D2',
}

/**
 * Malformed or scheme-less values that cannot resolve to a URL.
 */
export const UNRESOLVABLE_VALUES = [
  '',
  '   ',
  'not-a-url',
  'com.example.app',
  '%E0%A4%A',
  '%25E0%25A4%25A',
  'https%3A%2F%2Fbank.example.com%2F%ZZ',
]

/**
 * Applies `encodeURIComponent` to `value` the given number of times.
 */
export const encodeTimes = (value: string, times: number): string => {
  let encoded = value
  for (let i = 0; i < times; i++) encoded = encodeURIComponent(encoded)
  return encoded
}

/**
 * Mirrors the Connector's Navigate builder, which leaves a value unencoded when it
 * already holds escapes and no `%25`.
 */
export const connectorSmartEncode = (value: string): string =>
  /%[0-9A-F]{2}/i.test(value) && !/%25[0-9A-F]{2}/i.test(value) ? value : encodeURIComponent(value)

/**
 * Every complete URL paired with the number of encoding layers wrapped around it.
 */
export const LAYERED_URLS = [1, 2, 3].flatMap((layers) =>
  Object.entries(COMPLETE_URLS).map(
    ([shape, url]) => [layers, shape, url, encodeTimes(url, layers)] as const
  )
)
