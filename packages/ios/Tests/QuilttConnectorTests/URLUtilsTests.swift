import XCTest

@testable import QuilttConnector

final class URLUtilsTests: XCTestCase {
    func testIsEncoded_withPercent20() {
        XCTAssertTrue(URLUtils.isEncoded("hello%20world"))
    }

    func testIsEncoded_withPercent3A() {
        XCTAssertTrue(URLUtils.isEncoded("https%3A%2F%2Fexample.com"))
    }

    func testIsEncoded_withLowercaseHex() {
        XCTAssertTrue(URLUtils.isEncoded("hello%2fworld"))
    }

    func testIsEncoded_withPlainStringWithSpaces() {
        XCTAssertFalse(URLUtils.isEncoded("hello world"))
    }

    func testIsEncoded_withPlainUrl() {
        XCTAssertFalse(URLUtils.isEncoded("https://example.com"))
    }

    func testIsEncoded_withEmptyString() {
        XCTAssertFalse(URLUtils.isEncoded(""))
    }

    func testIsEncoded_withDoubleEncoded_returnsFalse() {
        // Double-encoded strings are not considered properly encoded
        XCTAssertFalse(URLUtils.isEncoded("https%253A%252F%252Fexample.com"))
    }

    func testSmartEncodeURIComponent_emptyString() {
        XCTAssertEqual(URLUtils.smartEncodeURIComponent(""), "")
    }

    func testSmartEncodeURIComponent_alreadyEncoded_returnsAsIs() {
        let encoded = "https%3A%2F%2Fexample.com%2Fcallback"
        XCTAssertEqual(URLUtils.smartEncodeURIComponent(encoded), encoded)
    }

    func testSmartEncodeURIComponent_plainUrl_getsEncoded() {
        let plain = "https://example.com/callback?foo=bar baz"
        let result = URLUtils.smartEncodeURIComponent(plain)
        XCTAssertNotEqual(result, plain)
        XCTAssertFalse(result.contains(" "))
    }

    // resolveUrl

    func testResolveUrl_withPlainHttpsUrl_returnsAsIs() {
        let url = "https://api.example.com/oauth?client_id=123"
        XCTAssertEqual(URLUtils.resolveUrl(url), url)
    }

    func testResolveUrl_withSingleEncodedHttpsUrl_decodesOnce() {
        let encoded = "https%3A%2F%2Fapi.example.com%2Foauth"
        XCTAssertEqual(URLUtils.resolveUrl(encoded), "https://api.example.com/oauth")
    }

    func testResolveUrl_withDoubleEncodedHttpsUrl_decodesToHttps() {
        let doubleEncoded = "https%253A%252F%252Fapi.example.com%252Foauth"
        XCTAssertEqual(URLUtils.resolveUrl(doubleEncoded), "https://api.example.com/oauth")
    }

    func testResolveUrl_withTripleEncodedHttpsUrl_decodesToHttps() {
        // Triple-encoded: https%25253A%25252F%25252Fapi.example.com%25252Foauth
        // Requires exactly 3 decodes to reach the plain HTTPS URL
        let tripleEncoded = "https%25253A%25252F%25252Fapi.example.com%25252Foauth"
        XCTAssertEqual(URLUtils.resolveUrl(tripleEncoded), "https://api.example.com/oauth")
    }

    func testResolveUrl_withNonHttpsUrl_returnsNil() {
        XCTAssertNil(URLUtils.resolveUrl("http://example.com"))
    }

    func testResolveUrl_withGarbageString_returnsNil() {
        XCTAssertNil(URLUtils.resolveUrl("not-a-url"))
    }

    // resolveEncodedUrl

    func testResolveEncodedUrl_returnsCompleteUrlsUnchanged() {
        for (shape, url) in URLFixtures.completeUrls {
            XCTAssertEqual(URLUtils.resolveEncodedUrl(url), url, shape)
        }
    }

    func testResolveEncodedUrl_removesUpToThreeLayersOfEncoding() {
        for layers in 1...3 {
            for (shape, url) in URLFixtures.completeUrls {
                let encoded = URLFixtures.encodeTimes(url, layers)
                XCTAssertEqual(URLUtils.resolveEncodedUrl(encoded), url, "\(layers) layer(s), \(shape)")
            }
        }
    }

    func testResolveEncodedUrl_keepsANestedQueryParameterInsideItsRedirectUri() throws {
        let url = "https://bank.example.com/oauth/authorize?client_id=quiltt&redirect_uri=https%3A%2F%2Faggregator.example.com%2Foauth%2Fcallback%3Fstep%3Dconsent%26member%3DMBR-1&scope=accounts+transactions&state=a%2Bb%3D%3D"
        let resolved = try XCTUnwrap(URLUtils.resolveEncodedUrl(URLFixtures.encodeTimes(url, 1)))

        XCTAssertNil(URLFixtures.queryValue("step", in: resolved))
        XCTAssertEqual(
            URLFixtures.queryValue("redirect_uri", in: resolved),
            "https://aggregator.example.com/oauth/callback?step=consent&member=MBR-1"
        )
        XCTAssertEqual(URLFixtures.queryValue("state", in: resolved), "a+b==")
    }

    func testResolveEncodedUrl_stopsAtTheDecodeLimit() {
        let url = "https://bank.example.com/login"

        XCTAssertNil(URLUtils.resolveEncodedUrl(URLFixtures.encodeTimes(url, 4)))
        XCTAssertEqual(URLUtils.resolveEncodedUrl(URLFixtures.encodeTimes(url, 4), maxDecodes: 4), url)
        XCTAssertNil(URLUtils.resolveEncodedUrl(URLFixtures.encodeTimes(url, 1), maxDecodes: 0))
    }

    func testResolveEncodedUrl_trimsWhitespaceAroundTheValueAndADecodedLayer() {
        XCTAssertEqual(
            URLUtils.resolveEncodedUrl("  https://bank.example.com/login\n"),
            "https://bank.example.com/login"
        )
        XCTAssertEqual(
            URLUtils.resolveEncodedUrl("%20https%3A%2F%2Fbank.example.com%2Flogin%20"),
            "https://bank.example.com/login"
        )
    }

    func testResolveEncodedUrl_returnsNilForUnresolvableValues() {
        for value in URLFixtures.unresolvableValues {
            XCTAssertNil(URLUtils.resolveEncodedUrl(value), "\"\(value)\"")
        }
    }

    func testResolveUrl_returnsHttpsUrlsWithEscapedComponentsUnchanged() {
        for layers in 0...3 {
            for (shape, url) in URLFixtures.httpsUrls {
                let encoded = URLFixtures.encodeTimes(url, layers)
                XCTAssertEqual(URLUtils.resolveUrl(encoded), url, "\(layers) layer(s), \(shape)")
            }
        }
    }

    func testResolveUrl_withEncodedNonHttpsUrl_returnsNil() {
        XCTAssertNil(URLUtils.resolveUrl(URLFixtures.encodeTimes("myapp://oauth/callback?x=1", 1)))
        XCTAssertNil(URLUtils.resolveUrl(URLFixtures.encodeTimes("http://example.com/oauth", 1)))
    }

    func testResolveUrl_resolvesEveryEncodingOfANavigateTarget() {
        let wrappers: [(String, (String) -> String)] = [
            ("encoded once", { URLFixtures.encodeTimes($0, 1) }),
            ("encoded by the MX handler and the Connector", {
                URLFixtures.connectorSmartEncode(URLFixtures.encodeTimes($0, 1))
            }),
            ("encoded three times", { URLFixtures.encodeTimes($0, 3) }),
        ]

        for (wrapper, wrap) in wrappers {
            for (shape, target) in URLFixtures.httpsUrls {
                // The Connector appends `source` and `channelId` after `url`.
                let event = "quilttconnector://Navigate?url=\(wrap(target))&source=quiltt&channelId=channel_test"
                let navigateUrl = URLFixtures.queryValue("url", in: event)

                XCTAssertEqual(
                    navigateUrl.flatMap { URLUtils.resolveUrl($0) }, target, "\(wrapper), \(shape)")
            }
        }
    }
}
