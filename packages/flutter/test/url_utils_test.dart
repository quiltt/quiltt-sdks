import 'package:flutter_test/flutter_test.dart';
import 'package:quiltt_connector/url_utils.dart';

import 'url_fixtures.dart';

void main() {
  group('URLUtils.isEncoded', () {
    test('returns true for percent-20 encoded string', () {
      expect(URLUtils.isEncoded('hello%20world'), isTrue);
    });

    test('returns true for percent-encoded URL characters', () {
      expect(URLUtils.isEncoded('https%3A%2F%2Fexample.com'), isTrue);
    });

    test('returns true for lowercase hex digits', () {
      expect(URLUtils.isEncoded('hello%2fworld'), isTrue);
    });

    test('returns false for plain string with spaces', () {
      expect(URLUtils.isEncoded('hello world'), isFalse);
    });

    test('returns false for plain URL', () {
      expect(URLUtils.isEncoded('https://example.com'), isFalse);
    });

    test('returns false for empty string', () {
      expect(URLUtils.isEncoded(''), isFalse);
    });

    test('returns false for double-encoded string', () {
      // Double-encoded strings are not considered properly encoded
      expect(URLUtils.isEncoded('https%253A%252F%252Fexample.com'), isFalse);
    });
  });

  group('URLUtils.isDoubleEncoded', () {
    test('returns true for double-encoded string', () {
      expect(
        URLUtils.isDoubleEncoded('https%253A%252F%252Fexample.com'),
        isTrue,
      );
    });

    test('returns false for single-encoded string', () {
      expect(URLUtils.isDoubleEncoded('https%3A%2F%2Fexample.com'), isFalse);
    });

    test('returns false for plain URL', () {
      expect(URLUtils.isDoubleEncoded('https://example.com'), isFalse);
    });

    test('returns false for empty string', () {
      expect(URLUtils.isDoubleEncoded(''), isFalse);
    });
  });

  group('URLUtils.smartEncodeURIComponent', () {
    test('returns empty string for empty input', () {
      expect(URLUtils.smartEncodeURIComponent(''), equals(''));
    });

    test('returns as-is when already encoded', () {
      const encoded = 'https%3A%2F%2Fexample.com%2Fcallback';
      expect(URLUtils.smartEncodeURIComponent(encoded), equals(encoded));
    });

    test('encodes an unencoded URL', () {
      const plain = 'https://example.com/callback?foo=bar baz';
      final result = URLUtils.smartEncodeURIComponent(plain);
      expect(result, isNot(equals(plain)));
      expect(result.contains(' '), isFalse);
    });
  });

  group('URLUtils.normalizeUrlEncoding', () {
    test('returns plain URL unchanged', () {
      const url = 'https://example.com';
      expect(URLUtils.normalizeUrlEncoding(url), equals(url));
    });

    test('returns single-encoded URL unchanged', () {
      const url = 'https%3A%2F%2Fexample.com';
      expect(URLUtils.normalizeUrlEncoding(url), equals(url));
    });

    test('decodes double-encoded URL exactly once', () {
      const doubleEncoded = 'https%253A%252F%252Fexample.com';
      final result = URLUtils.normalizeUrlEncoding(doubleEncoded);
      expect(result, equals('https%3A%2F%2Fexample.com'));
    });

    completeUrls.forEach((shape, url) {
      test('returns a URL with $shape unchanged', () {
        expect(URLUtils.normalizeUrlEncoding(url), equals(url));
      });
    });
  });
  group('URLUtils.resolveEncodedUrl', () {
    completeUrls.forEach((shape, url) {
      test('returns a URL with $shape unchanged', () {
        expect(URLUtils.resolveEncodedUrl(url), equals(url));
      });

      for (final layers in [1, 2, 3]) {
        test('removes $layers layer(s) of encoding from a URL with $shape', () {
          expect(
            URLUtils.resolveEncodedUrl(encodeTimes(url, layers)),
            equals(url),
          );
        });
      }
    });

    test('keeps a nested query parameter inside its redirect_uri', () {
      final url = completeUrls['a nested redirect_uri with its own query']!;
      final resolved = Uri.parse(
        URLUtils.resolveEncodedUrl(Uri.encodeComponent(url))!,
      );

      expect(resolved.queryParameters.containsKey('step'), isFalse);
      expect(
        resolved.queryParameters['redirect_uri'],
        equals(
          'https://aggregator.example.com/oauth/callback?step=consent&member=MBR-1',
        ),
      );
      expect(resolved.queryParameters['state'], equals('a+b=='));
    });

    test('stops at the decode limit', () {
      const url = 'https://bank.example.com/login';

      expect(URLUtils.resolveEncodedUrl(encodeTimes(url, 4)), isNull);
      expect(
        URLUtils.resolveEncodedUrl(encodeTimes(url, 4), maxDecodes: 4),
        equals(url),
      );
      expect(
        URLUtils.resolveEncodedUrl(Uri.encodeComponent(url), maxDecodes: 0),
        isNull,
      );
    });

    test('trims whitespace around the value and around a decoded layer', () {
      expect(
        URLUtils.resolveEncodedUrl('  https://bank.example.com/login\n'),
        equals('https://bank.example.com/login'),
      );
      expect(
        URLUtils.resolveEncodedUrl(
          '%20https%3A%2F%2Fbank.example.com%2Flogin%20',
        ),
        equals('https://bank.example.com/login'),
      );
    });

    for (final value in unresolvableValues) {
      test('returns null for "$value"', () {
        expect(URLUtils.resolveEncodedUrl(value), isNull);
      });
    }
  });
}
