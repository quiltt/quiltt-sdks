package app.quiltt.connector

import android.net.Uri

/**
 * URL vectors shared by the encoding tests, matching the other SDKs' suites.
 */
object UrlFixtures {
    /** Complete URLs whose own components carry percent-escapes. */
    val completeUrls = linkedMapOf(
        "a nested redirect_uri with its own query" to
            "https://bank.example.com/oauth/authorize?client_id=quiltt&redirect_uri=https%3A%2F%2Faggregator.example.com%2Foauth%2Fcallback%3Fstep%3Dconsent%26member%3DMBR-1&scope=accounts+transactions&state=a%2Bb%3D%3D",
        "a redirect nested two levels deep" to
            "https://bank.example.com/authorize?redirect_uri=https%3A%2F%2Faggregator.example.com%2Fcallback%3Freturn_to%3Dhttps%253A%252F%252Fapp.example.com%252Fdone%253Fstep%253D2",
        "an encoded and a literal fragment" to
            "https://bank.example.com/authorize?redirect_uri=https%3A%2F%2Faggregator.example.com%2Fcb%23step%3D2#consent",
        "encoded UTF-8" to "https://bank.example.com/authorize?name=Jos%C3%A9&city=S%C3%A3o%20Paulo",
        "an encoded percent sign" to "https://bank.example.com/offer?discount=50%25&note=100%25%20sure",
        "lowercase escapes" to
            "https://bank.example.com/authorize?redirect_uri=https%3a%2f%2faggregator.example.com%2fcb%3fstep%3d2",
        "a port and no query" to "https://bank.example.com:8443/login",
        "a custom scheme" to "myapp://oauth/callback?next=%2Fhome%3Ftab%3Daccounts%26step%3D2",
    )

    /** The complete URLs that Navigate may open. */
    val httpsUrls = completeUrls.filterValues { it.startsWith("https:") }

    /** Malformed or scheme-less values that cannot resolve to a URL. */
    val unresolvableValues = listOf(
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
    )

    /** Applies [Uri.encode], which matches JavaScript's encodeURIComponent, [times] times. */
    fun encodeTimes(value: String, times: Int): String =
        (0 until times).fold(value) { encoded, _ -> Uri.encode(encoded) }

    /**
     * Mirrors the Connector's Navigate builder, which leaves a value unencoded when it already
     * holds escapes and no `%25`.
     */
    fun connectorSmartEncode(value: String): String {
        val hasEscapes = "%[0-9A-F]{2}".toRegex(RegexOption.IGNORE_CASE).containsMatchIn(value)
        val hasEncodedPercent = "%25[0-9A-F]{2}".toRegex(RegexOption.IGNORE_CASE).containsMatchIn(value)
        return if (hasEscapes && !hasEncodedPercent) value else Uri.encode(value)
    }
}
