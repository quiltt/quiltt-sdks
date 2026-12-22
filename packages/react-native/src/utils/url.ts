// A readable scheme delimiter means the value is a complete URL rather than an encoded one.
const URL_SCHEME = /^[a-z][a-z0-9+.-]*:/i

/**
 * Removes whole layers of percent-encoding from a URL until its scheme is readable.
 *
 * @remarks
 * A URL whose scheme is already readable is returned unchanged. Its escapes belong to
 * its own components, such as a nested `redirect_uri`, and decoding them would move
 * nested query parameters into the outer URL.
 *
 * @param value - A URL that may be percent-encoded one or more times.
 * @param maxDecodes - The most layers to remove. Defaults to 3.
 * @returns The URL, or `null` when no scheme appears within `maxDecodes` layers or an
 * escape sequence is malformed.
 *
 * @internal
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
 * Checks if a string appears to be already URL encoded
 * @param str - The string to check
 * @returns boolean indicating if the string appears to be URL encoded
 */
export const isEncoded = (str: string): boolean => {
  // Check for typical URL encoding patterns like %20, %3A, etc.
  const hasEncodedChars = /%[0-9A-F]{2}/i.test(str)

  // Check if double encoding has occurred (e.g., %253A instead of %3A)
  const hasDoubleEncoding = /%25[0-9A-F]{2}/i.test(str)

  // If we have encoded chars but no double encoding, it's likely properly encoded
  return hasEncodedChars && !hasDoubleEncoding
}

/**
 * Smart URL encoder that ensures a string is encoded exactly once
 * @param str - The string to encode
 * @returns A properly URL encoded string
 */
export const smartEncodeURIComponent = (str: string): string => {
  if (!str) return str

  // If it's already encoded, return as is
  if (isEncoded(str)) {
    console.log('URL already encoded, skipping encoding')
    return str
  }

  // Otherwise, encode it
  const encoded = encodeURIComponent(str)
  console.log('URL encoded')
  return encoded
}

/**
 * Creates a URL with proper parameter encoding
 * @param baseUrl - The base URL string
 * @param params - Object containing key-value pairs to be added as search params
 * @returns A properly formatted URL string
 */
export const createUrlWithParams = (baseUrl: string, params: Record<string, string>): string => {
  try {
    const url = new URL(baseUrl)

    // Add each parameter without additional encoding
    // (URLSearchParams.append will encode them automatically)
    Object.entries(params).forEach(([key, value]) => {
      // Skip undefined or null values
      if (value == null) return

      // URLSearchParams encodes the value, so it takes the decoded URL.
      if (key === 'oauth_redirect_url') {
        url.searchParams.append(key, resolveEncodedUrl(value) ?? value)
      } else {
        url.searchParams.append(key, value)
      }
    })

    return url.toString()
  } catch (error) {
    console.error('Error creating URL with params:', error)
    return baseUrl
  }
}

/**
 * Checks if a string appears to be double-encoded
 */
const isDoubleEncoded = (str: string): boolean => {
  if (!str) return false
  return /%25[0-9A-F]{2}/i.test(str)
}

/**
 * Decodes a URL once when the whole URL is double-encoded.
 *
 * @remarks
 * A URL with a readable scheme is returned unchanged, because its escapes belong to its
 * own components.
 *
 * @param urlStr - The URL to normalize.
 * @returns The normalized URL.
 */
export const normalizeUrlEncoding = (urlStr: string): string => {
  if (isDoubleEncoded(urlStr) && !URL_SCHEME.test(urlStr)) {
    console.log('Detected double-encoded URL:', urlStr)
    const normalized = decodeURIComponent(urlStr)
    console.log('Normalized to:', normalized)
    return normalized
  }
  return urlStr
}
