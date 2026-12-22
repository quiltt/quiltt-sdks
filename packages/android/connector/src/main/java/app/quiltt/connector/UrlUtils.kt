package app.quiltt.connector

import android.net.Uri
import java.io.ByteArrayOutputStream
import java.nio.ByteBuffer
import java.nio.charset.CharacterCodingException
import java.nio.charset.CodingErrorAction

object UrlUtils {
    // A readable scheme delimiter means the value is a complete URL rather than an encoded one.
    private val urlScheme = "^[a-z][a-z0-9+.\\-]*:".toRegex(RegexOption.IGNORE_CASE)

    /**
     * Checks if a string appears to be already URL encoded
     */
    fun isEncoded(str: String): Boolean {
        // Check for typical URL encoding patterns like %20, %3A, etc.
        val hasEncodedChars = "%[0-9A-F]{2}".toRegex(RegexOption.IGNORE_CASE).containsMatchIn(str)

        // Double-encoded strings (e.g. %253A) are not considered properly encoded
        val hasDoubleEncoding = "%25[0-9A-F]{2}".toRegex(RegexOption.IGNORE_CASE).containsMatchIn(str)

        return hasEncodedChars && !hasDoubleEncoding
    }
    
    /**
     * Smart URL encoder that ensures a string is encoded exactly once
     */
    fun smartEncodeURIComponent(str: String): String {
        if (str.isEmpty()) return str
        
        // If it's already encoded, return as is
        if (isEncoded(str)) {
            println("URL already encoded, skipping encoding: $str")
            return str
        }
        
        // Otherwise, encode it
        val encoded = Uri.encode(str)
        println("URL encoded from: $str to: $encoded")
        return encoded
    }

    /**
     * Removes whole layers of percent-encoding from [value] until its scheme is readable.
     *
     * A URL whose scheme is already readable is returned unchanged: its escapes belong to its
     * own components, such as a nested `redirect_uri`, and decoding them would move nested
     * query parameters into the outer URL.
     *
     * @param value A URL that may be percent-encoded one or more times.
     * @param maxDecodes The most layers to remove.
     * @return The URL, or null when no scheme appears within [maxDecodes] layers or an escape
     *   sequence is malformed.
     */
    fun resolveEncodedUrl(value: String, maxDecodes: Int = 3): String? {
        var current = value.trim()
        var decodes = 0

        while (!urlScheme.containsMatchIn(current)) {
            if (decodes == maxDecodes) return null
            val decoded = decodeComponent(current)?.trim() ?: return null
            if (decoded == current) return null
            current = decoded
            decodes++
        }

        return current
    }

    /**
     * Resolves [urlString] with [resolveEncodedUrl] and returns it only when it is an HTTPS URL.
     *
     * @param urlString The possibly-encoded URL string.
     * @param maxAttempts The most encoding layers to remove.
     * @return The resolved HTTPS URL string, or null if it could not be resolved.
     */
    fun resolveUrl(urlString: String, maxAttempts: Int = 3): String? {
        val resolved = resolveEncodedUrl(urlString, maxAttempts) ?: return null
        val isHttps = Uri.parse(resolved).scheme?.equals("https", ignoreCase = true) == true
        return if (isHttps) resolved else null
    }

    // Uri.decode substitutes U+FFFD for a malformed escape, which would turn a broken layer into
    // a URL with different contents, so this decoder fails instead.
    private fun decodeComponent(value: String): String? {
        val decoder = Charsets.UTF_8.newDecoder()
            .onMalformedInput(CodingErrorAction.REPORT)
            .onUnmappableCharacter(CodingErrorAction.REPORT)
        val decoded = StringBuilder()
        val bytes = ByteArrayOutputStream()

        fun flushBytes(): Boolean {
            if (bytes.size() == 0) return true
            return try {
                decoded.append(decoder.decode(ByteBuffer.wrap(bytes.toByteArray())))
                bytes.reset()
                true
            } catch (e: CharacterCodingException) {
                false
            }
        }

        var index = 0
        while (index < value.length) {
            val char = value[index]
            if (char != '%') {
                if (!flushBytes()) return null
                decoded.append(char)
                index++
                continue
            }

            if (index + 2 >= value.length) return null
            val high = Character.digit(value[index + 1], 16)
            val low = Character.digit(value[index + 2], 16)
            if (high < 0 || low < 0) return null
            bytes.write(high * 16 + low)
            index += 3
        }

        return if (flushBytes()) decoded.toString() else null
    }
}