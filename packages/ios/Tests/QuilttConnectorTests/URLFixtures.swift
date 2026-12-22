import Foundation

/// URL vectors shared by the encoding tests, matching the other SDKs' suites.
enum URLFixtures {
    /// Complete URLs whose own components carry percent-escapes.
    static let completeUrls: KeyValuePairs<String, String> = [
        "a nested redirect_uri with its own query":
            "https://bank.example.com/oauth/authorize?client_id=quiltt&redirect_uri=https%3A%2F%2Faggregator.example.com%2Foauth%2Fcallback%3Fstep%3Dconsent%26member%3DMBR-1&scope=accounts+transactions&state=a%2Bb%3D%3D",
        "a redirect nested two levels deep":
            "https://bank.example.com/authorize?redirect_uri=https%3A%2F%2Faggregator.example.com%2Fcallback%3Freturn_to%3Dhttps%253A%252F%252Fapp.example.com%252Fdone%253Fstep%253D2",
        "an encoded and a literal fragment":
            "https://bank.example.com/authorize?redirect_uri=https%3A%2F%2Faggregator.example.com%2Fcb%23step%3D2#consent",
        "encoded UTF-8": "https://bank.example.com/authorize?name=Jos%C3%A9&city=S%C3%A3o%20Paulo",
        "an encoded percent sign": "https://bank.example.com/offer?discount=50%25&note=100%25%20sure",
        "lowercase escapes":
            "https://bank.example.com/authorize?redirect_uri=https%3a%2f%2faggregator.example.com%2fcb%3fstep%3d2",
        "a port and no query": "https://bank.example.com:8443/login",
        "a custom scheme": "myapp://oauth/callback?next=%2Fhome%3Ftab%3Daccounts%26step%3D2",
    ]

    /// The complete URLs that Navigate may open.
    static var httpsUrls: [(String, String)] {
        completeUrls.filter { $0.value.hasPrefix("https:") }.map { ($0.key, $0.value) }
    }

    /// Malformed or scheme-less values that cannot resolve to a URL.
    static let unresolvableValues = [
        "",
        "   ",
        "not-a-url",
        "com.example.app",
        "%E0%A4%A",
        "%25E0%25A4%25A",
        "https%3A%2F%2Fbank.example.com%2F%ZZ",
        // Escapes that are well formed but are not valid UTF-8.
        "https%3A%2F%2Fbank.example.com%2F%C3%28",
        "%+1",
    ]

    // The characters JavaScript's encodeURIComponent leaves unescaped.
    private static let componentAllowed = CharacterSet(
        charactersIn: "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_.!~*'()")

    /// Percent-encodes `value` as JavaScript's encodeURIComponent does, `times` times.
    static func encodeTimes(_ value: String, _ times: Int) -> String {
        (0..<times).reduce(value) { encoded, _ in
            encoded.addingPercentEncoding(withAllowedCharacters: componentAllowed) ?? encoded
        }
    }

    /// Mirrors the Connector's Navigate builder, which leaves a value unencoded when it
    /// already holds escapes and no `%25`.
    static func connectorSmartEncode(_ value: String) -> String {
        let hasEscapes =
            value.range(of: "%[0-9A-F]{2}", options: [.regularExpression, .caseInsensitive]) != nil
        let hasEncodedPercent =
            value.range(of: "%25[0-9A-F]{2}", options: [.regularExpression, .caseInsensitive]) != nil
        return hasEscapes && !hasEncodedPercent ? value : encodeTimes(value, 1)
    }

    /// The value of the first query item named `name` in `url`.
    static func queryValue(_ name: String, in url: String) -> String? {
        URLComponents(string: url)?.queryItems?.first { $0.name == name }?.value
    }
}
