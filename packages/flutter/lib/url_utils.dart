import 'package:flutter/foundation.dart';

/// Utility functions for handling URL encoding/decoding
class URLUtils {
  // A readable scheme delimiter means the value is a complete URL rather than an
  // encoded one.
  static final _urlScheme = RegExp(
    r'^[a-z][a-z0-9+.\-]*:',
    caseSensitive: false,
  );

  /// Removes whole layers of percent-encoding from [value] until its scheme is
  /// readable.
  ///
  /// A URL whose scheme is already readable is returned unchanged: its escapes
  /// belong to its own components, such as a nested `redirect_uri`, and decoding
  /// them would move nested query parameters into the outer URL. Returns null
  /// when no scheme appears within [maxDecodes] layers or an escape sequence is
  /// malformed.
  static String? resolveEncodedUrl(String value, {int maxDecodes = 3}) {
    var current = value.trim();

    for (var decodes = 0; !_urlScheme.hasMatch(current); decodes++) {
      if (decodes == maxDecodes) return null;

      final String decoded;
      try {
        decoded = Uri.decodeComponent(current).trim();
      } catch (_) {
        return null;
      }

      if (decoded == current) return null;
      current = decoded;
    }

    return current;
  }

  /// Checks if a string appears to be already URL encoded
  static bool isEncoded(String string) {
    if (string.isEmpty) return false;

    // Check for typical URL encoding patterns like %20, %3A, etc.
    final hasEncodedChars = RegExp(
      r'%[0-9A-F]{2}',
      caseSensitive: false,
    ).hasMatch(string);

    // Double-encoded strings (e.g. %253A) are not considered properly encoded —
    // normalizeUrlEncoding should be used to fix them first.
    final hasDoubleEncoding = RegExp(
      r'%25[0-9A-F]{2}',
      caseSensitive: false,
    ).hasMatch(string);

    return hasEncodedChars && !hasDoubleEncoding;
  }

  /// Smart URL encoder that ensures a string is encoded exactly once
  static String smartEncodeURIComponent(String string) {
    if (string.isEmpty) return string;

    // If it's already encoded, return as is
    if (isEncoded(string)) {
      debugPrint('URL already encoded, skipping encoding: $string');
      return string;
    }

    // Otherwise, encode it with error handling
    try {
      final encoded = Uri.encodeComponent(string);
      debugPrint('URL encoded from: $string to: $encoded');
      return encoded;
    } catch (error) {
      debugPrint('URL encoding failed for: $string, returning original');
      return string; // Fallback like iOS does
    }
  }

  /// Checks if a string appears to be double-encoded
  static bool isDoubleEncoded(String string) {
    if (string.isEmpty) return false;
    return RegExp(r'%25[0-9A-F]{2}', caseSensitive: false).hasMatch(string);
  }

  /// Decodes a URL once when the whole URL is double-encoded.
  ///
  /// A URL with a readable scheme is returned unchanged, because its escapes
  /// belong to its own components.
  static String normalizeUrlEncoding(String urlString) {
    if (isDoubleEncoded(urlString) && !_urlScheme.hasMatch(urlString)) {
      debugPrint('Detected double-encoded URL: $urlString');
      final normalized = Uri.decodeComponent(urlString);
      debugPrint('Normalized to: $normalized');
      return normalized;
    }
    return urlString;
  }
}
