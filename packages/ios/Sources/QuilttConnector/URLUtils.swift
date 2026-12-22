import Foundation

/// Utility functions for handling URL encoding/decoding
class URLUtils {
    /**
     Checks if a string appears to be already URL encoded
     - Parameter string: The string to check
     - Returns: Boolean indicating if the string appears to be URL encoded
     */
    static func isEncoded(_ string: String) -> Bool {
        // Check for typical URL encoding patterns like %20, %3A, etc.
        let hasEncodedChars = string.range(of: "%[0-9A-F]{2}", options: [.regularExpression, .caseInsensitive]) != nil

        // Double-encoded strings (e.g. %253A) are not considered properly encoded
        let hasDoubleEncoding =
            string.range(of: "%25[0-9A-F]{2}", options: [.regularExpression, .caseInsensitive]) != nil

        return hasEncodedChars && !hasDoubleEncoding
    }

    /**
     Smart URL encoder that ensures a string is encoded exactly once
     - Parameter string: The string to encode
     - Returns: A properly URL encoded string
     */
    static func smartEncodeURIComponent(_ string: String) -> String {
        if string.isEmpty { return string }

        // If it's already encoded, return as is
        if isEncoded(string) {
            print("URL already encoded, skipping encoding: \(string)")
            return string
        }

        // Otherwise, encode it
        guard let encoded = string.addingPercentEncoding(withAllowedCharacters: .urlQueryAllowed)
        else {
            return string
        }
        print("URL encoded from: \(string) to: \(encoded)")
        return encoded
    }

    /**
     Removes whole layers of percent-encoding from a URL until its scheme is readable.

     A URL whose scheme is already readable is returned unchanged: its escapes belong to its
     own components, such as a nested `redirect_uri`, and decoding them would move nested
     query parameters into the outer URL.

     - Parameter value: A URL that may be percent-encoded one or more times
     - Parameter maxDecodes: The most layers to remove
     - Returns: The URL, or nil when no scheme appears within `maxDecodes` layers or an
       escape sequence is malformed
     */
    static func resolveEncodedUrl(_ value: String, maxDecodes: Int = 3) -> String? {
        var current = value.trimmingCharacters(in: .whitespacesAndNewlines)
        var decodes = 0

        while !hasScheme(current) {
            guard decodes < maxDecodes,
                let decoded = current.removingPercentEncoding?
                    .trimmingCharacters(in: .whitespacesAndNewlines),
                decoded != current
            else { return nil }

            current = decoded
            decodes += 1
        }

        return current
    }

    /**
     Resolves a URL with `resolveEncodedUrl` and returns it only when it is an HTTPS URL.

     - Parameter urlString: The possibly-encoded URL string
     - Parameter maxAttempts: The most encoding layers to remove
     - Returns: The resolved HTTPS URL string, or nil if it could not be resolved
     */
    static func resolveUrl(_ urlString: String, maxAttempts: Int = 3) -> String? {
        guard let resolved = resolveEncodedUrl(urlString, maxDecodes: maxAttempts),
            let url = URL(string: resolved),
            url.scheme?.lowercased() == "https"
        else { return nil }

        return resolved
    }

    // A readable scheme delimiter means the value is a complete URL rather than an encoded one.
    private static func hasScheme(_ value: String) -> Bool {
        value.range(of: "^[A-Za-z][A-Za-z0-9+.-]*:", options: .regularExpression) != nil
    }
}
