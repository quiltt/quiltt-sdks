/**
 * Host allowlist for the URLs the SDK is told to talk to.
 *
 * These values reach the SDK through build-time configuration, so the check
 * below is a guardrail rather than a security boundary: it cannot stop anyone
 * who controls the build. What it does catch is a base URL that points somewhere
 * unintended — a mistake in an environment's configuration, or a change made by
 * someone who can edit a deploy variable but not the code.
 */

/**
 * Domains the SDK talks to over TLS. A Quiltt service is always a subdomain of
 * one of these, at whatever depth the environment uses.
 */
const QUILTT_HOST_DOMAINS = ['quiltt.io', 'quiltt.dev', 'quiltt.app']

/** Hosts that only ever refer to the machine the code is running on. */
const LOOPBACK_HOSTNAMES = ['localhost', '127.0.0.1', '::1']

/** A Quiltt host is only ever reachable over TLS. */
const TRUSTED_SCHEMES = ['https', 'wss']

/** A local service is served in the clear, and websockets follow with `ws`. */
const LOCAL_SCHEMES = ['http', 'https', 'ws', 'wss']

type ParsedOrigin = {
  scheme: string
  host: string
  /** The port as the parser reports it, absent when none is written. */
  port?: string
  /** Set when a bracketed host is the loopback address. */
  addressIsLoopback?: boolean
}

const matchesDomain = (host: string, domain: string) =>
  host === domain || host.endsWith(`.${domain}`)

const IPV6_GROUP = /^[0-9a-f]{1,4}$/i

/** The eight groups of an IPv6 address, or `undefined` when the text is not one. */
const parseIpv6 = (text: string): number[] | undefined => {
  const [head, tail, ...rest] = text.split('::')
  if (rest.length > 0) return undefined

  const parseGroups = (part: string): number[] | undefined => {
    if (part === '') return []

    const groups: number[] = []
    for (const group of part.split(':')) {
      if (!IPV6_GROUP.test(group)) return undefined
      groups.push(Number.parseInt(group, 16))
    }
    return groups
  }

  const leading = parseGroups(head)
  const trailing = parseGroups(tail ?? '')
  if (!leading || !trailing) return undefined

  if (tail === undefined) return leading.length === 8 ? leading : undefined
  if (leading.length + trailing.length > 7) return undefined

  return [...leading, ...new Array(8 - leading.length - trailing.length).fill(0), ...trailing]
}

/**
 * Whether the address is `::1`. Every group is zero except the last, which is
 * one, so an address written in full and the same address written short agree.
 */
const isLoopbackAddress = (groups: number[]): boolean =>
  groups.slice(0, 7).every((group) => group === 0) && groups[7] === 1

/** The largest port a URL parser accepts; a larger number leaves no URL to open. */
const MAX_PORT = 65535

const isPort = (text: string): boolean =>
  text === '' || (/^\d+$/.test(text) && Number(text) <= MAX_PORT)

/**
 * The port as the URL parser reports it. Leading zeros carry no meaning, so
 * `0443` names the default port rather than a different one.
 */
const parsePort = (text: string): string | undefined => {
  const digits = text.replace(/^0+(?=\d)/, '')
  return digits === '' ? undefined : digits
}

/**
 * A URL handed to the SDK is printable ASCII, with no backslash. Anything else
 * is refused before matching, because the URL parser reinterprets or drops those
 * characters, so a value can be read one way here and another way when it is
 * navigated to.
 *
 * A backslash is the dangerous one. For the schemes used here it ends the
 * authority, so `https://evil.example\@.quiltt.app` splits as host
 * `.quiltt.app` — which this allowlist accepts — while a browser resolves the
 * host to `evil.example` and reads the rest as a path. Anything built from that
 * value, session token included, then goes to `evil.example`. Tab, line feed and
 * carriage return hide the same difference, since the parser strips them
 * wherever they appear.
 *
 * The ranges are printable ASCII with `\x5c` (backslash) carved out.
 */
const ALLOWED_URL_CHARACTERS = /^[\x21-\x5b\x5d-\x7e]+$/

/**
 * Characters a URL parser refuses to find in a host, plus the percent sign.
 *
 * Rejecting exactly what a parser rejects is what keeps this aligned with it: a
 * host the browser will not accept must not be accepted here, or callers are
 * handed a URL they cannot navigate to. `%` is included because a percent escape
 * in a host is not something a parser resolves, and it is host-scoped rather
 * than global so a percent-encoded path or query still works.
 *
 * Control characters and spaces are already refused for the whole value, so only
 * the printable code points appear here.
 *
 * @see {@link https://url.spec.whatwg.org/#forbidden-host-code-point}
 */
const FORBIDDEN_HOST_CHARACTERS = /[#%/:<>?@[\]^|\\]/

/**
 * Splits an absolute URL into the parts the allowlist cares about.
 *
 * Hand-rolled rather than using `new URL()`, which this module cannot rely on:
 * it is loaded by the React Native and Capacitor packages, where the global
 * `URL` polyfill does not implement `hostname` dependably. Anything unparseable
 * yields `undefined`, which callers treat as untrusted.
 *
 * @remarks
 * The checks here exist to keep this in step with a real URL parser. When it disagrees with the
 * browser, the allowlist stops meaning what it says.
 */
const parseOrigin = (value: string): ParsedOrigin | undefined => {
  const candidate = value.trim()
  if (!ALLOWED_URL_CHARACTERS.test(candidate)) return undefined

  const match = candidate.match(/^([a-z][a-z0-9+.-]*):\/\/([^/?#]+)/i)
  if (!match) return undefined

  const scheme = match[1].toLowerCase()

  // Drop userinfo before matching, since it does not affect where a request
  // lands: whatever follows the last `@` is the host actually reached, so a
  // userinfo segment that merely looks like a Quiltt host must not be trusted.
  const authority = match[2].slice(match[2].lastIndexOf('@') + 1)
  if (!authority) return undefined

  // A bracketed host is an IPv6 address or nothing, since a URL parser has no
  // other kind of bracketed host. Reading the brackets as punctuation would
  // approve `https://[quiltt.io]`, which no parser will open.
  if (authority.startsWith('[')) {
    const end = authority.indexOf(']')
    if (end === -1) return undefined

    const groups = parseIpv6(authority.slice(1, end))
    if (!groups) return undefined

    const remainder = authority.slice(end + 1)
    if (remainder !== '' && !remainder.startsWith(':')) return undefined
    if (!isPort(remainder.slice(1))) return undefined

    // No rule reads the port of a bracketed host: a Quiltt host is never
    // bracketed, and a local one accepts every port.
    const parsed: ParsedOrigin = { scheme, host: authority.slice(1, end).toLowerCase() }
    if (isLoopbackAddress(groups)) parsed.addressIsLoopback = true
    return parsed
  }

  // Exactly one colon may separate the port. Splitting on the first would let a
  // further segment read as part of the host while the parser refuses the value.
  const separator = authority.lastIndexOf(':')
  const rawHost = separator === -1 ? authority : authority.slice(0, separator)
  const port = separator === -1 ? '' : authority.slice(separator + 1)
  if (!rawHost || rawHost.includes(':') || !isPort(port)) return undefined

  const host = rawHost.toLowerCase()
  if (FORBIDDEN_HOST_CHARACTERS.test(host)) return undefined

  return { scheme, host, port: parsePort(port) }
}

export type TrustedUrlOptions = {
  /**
   * Accept loopback hosts — `localhost`, `127.0.0.1`, `::1` — over a plain
   * connection, so the SDK can reach a service running on the local machine.
   *
   * Off by default. A caller checking where a message came *from* should not
   * widen its trust to whatever happens to be listening locally.
   */
  allowLocalHosts?: boolean

  /**
   * Extra domains to treat as local, each matching itself and any subdomain.
   *
   * Supply this for a wildcard DNS service that resolves subdomains to the
   * loopback interface, which is one way to run a service-per-subdomain setup
   * on a developer's machine. The SDK names no such domain itself, so a setup
   * that needs one keeps it in its own configuration.
   */
  localHostDomains?: string[]
}

/**
 * True when `value` is an absolute URL the SDK is willing to talk to.
 *
 * A Quiltt host must be served over TLS, so a downgrade to `http://` is refused
 * even when the host is correct. A host that is neither Quiltt nor an allowed
 * local host is refused outright, which keeps a misconfigured or tampered base
 * URL from pointing the SDK somewhere else.
 *
 * @example Checking trusted URLs
 * ```ts
 * isTrustedQuilttUrl('https://api.quiltt.io') // true
 * isTrustedQuilttUrl('https://a.b.quiltt.dev') // true
 * isTrustedQuilttUrl('wss://api.quiltt.io') // true
 * isTrustedQuilttUrl('http://api.quiltt.io') // false
 * isTrustedQuilttUrl('https://api.quiltt.io.evil.com') // false
 * isTrustedQuilttUrl('https://api.quiltt.io:8443') // false
 * isTrustedQuilttUrl('http://localhost:3000') // false
 * isTrustedQuilttUrl('http://localhost:3000', { allowLocalHosts: true }) // true
 * ```
 */
export const isTrustedQuilttUrl = (value: string, options: TrustedUrlOptions = {}): boolean => {
  const origin = parseOrigin(value)
  if (!origin) return false

  if (QUILTT_HOST_DOMAINS.some((domain) => matchesDomain(origin.host, domain))) {
    // Only the ports a Quiltt service actually listens on: an explicit
    // `https://api.quiltt.io:8443` names something the SDK does not know.
    const defaultPort = origin.port === undefined || origin.port === '443'

    return defaultPort && TRUSTED_SCHEMES.includes(origin.scheme)
  }

  const isLoopback =
    !!options.allowLocalHosts &&
    (origin.addressIsLoopback || LOOPBACK_HOSTNAMES.includes(origin.host))
  const isLocalDomain = (options.localHostDomains ?? []).some((domain) =>
    matchesDomain(origin.host, domain)
  )

  return (isLoopback || isLocalDomain) && LOCAL_SCHEMES.includes(origin.scheme)
}
