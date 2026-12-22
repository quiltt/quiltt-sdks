---
description: 'URL encoding rules for Connector OAuth, app launcher, and Navigate URLs. Read when changing URL handling or shared URL helpers in any SDK; covers scheme detection, decode limits, builder encoding, and the test vectors every SDK mirrors.'
applyTo: 'packages/core/src/utils/url.ts, packages/core/tests/utils/url.test.ts, packages/core/tests/fixtures/urls.ts, packages/react-native/src/utils/url.ts, packages/react-native/src/components/QuilttConnector.tsx, packages/react-native/tests/utils/url.test.ts, packages/react-native/tests/fixtures/urls.ts, packages/react-native/tests/components/QuilttConnector.test.tsx, packages/capacitor/src/utils.ts, packages/capacitor/src/components/react/QuilttConnector.tsx, packages/capacitor/src/components/vue/QuilttConnector.ts, packages/capacitor/tests/utils.test.ts, packages/capacitor/tests/fixtures/urls.ts, packages/capacitor/tests/react/QuilttConnector.test.tsx, packages/capacitor/tests/vue/QuilttConnector.test.ts, packages/flutter/lib/url_utils.dart, packages/flutter/lib/src/platform/quiltt_connector_mobile.dart, packages/flutter/test/url_utils_test.dart, packages/flutter/test/url_fixtures.dart, packages/flutter/test/quiltt_connector_mobile_test.dart, packages/flutter/test/oauth_utils_test.dart, packages/android/connector/src/main/java/app/quiltt/connector/UrlUtils.kt, packages/android/connector/src/main/java/app/quiltt/connector/QuilttConnectorWebView.kt, packages/android/connector/src/test/java/app/quiltt/connector/UrlUtilsTest.kt, packages/android/connector/src/test/java/app/quiltt/connector/UrlFixtures.kt, packages/android/connector/src/test/java/app/quiltt/connector/QuilttConnectorWebViewTest.kt, packages/ios/Sources/QuilttConnector/URLUtils.swift, packages/ios/Sources/QuilttConnector/QuilttConnectorWebview.swift, packages/ios/Tests/QuilttConnectorTests/URLUtilsTests.swift, packages/ios/Tests/QuilttConnectorTests/URLFixtures.swift, packages/ios/Tests/QuilttConnectorTests/QuilttConnectorWebViewTests.swift'
paths:
  - 'packages/core/src/utils/url.ts'
  - 'packages/core/tests/utils/url.test.ts'
  - 'packages/core/tests/fixtures/urls.ts'
  - 'packages/react-native/src/utils/url.ts'
  - 'packages/react-native/src/components/QuilttConnector.tsx'
  - 'packages/react-native/tests/utils/url.test.ts'
  - 'packages/react-native/tests/fixtures/urls.ts'
  - 'packages/react-native/tests/components/QuilttConnector.test.tsx'
  - 'packages/capacitor/src/utils.ts'
  - 'packages/capacitor/src/components/react/QuilttConnector.tsx'
  - 'packages/capacitor/src/components/vue/QuilttConnector.ts'
  - 'packages/capacitor/tests/utils.test.ts'
  - 'packages/capacitor/tests/fixtures/urls.ts'
  - 'packages/capacitor/tests/react/QuilttConnector.test.tsx'
  - 'packages/capacitor/tests/vue/QuilttConnector.test.ts'
  - 'packages/flutter/lib/url_utils.dart'
  - 'packages/flutter/lib/src/platform/quiltt_connector_mobile.dart'
  - 'packages/flutter/test/url_utils_test.dart'
  - 'packages/flutter/test/url_fixtures.dart'
  - 'packages/flutter/test/quiltt_connector_mobile_test.dart'
  - 'packages/flutter/test/oauth_utils_test.dart'
  - 'packages/android/connector/src/main/java/app/quiltt/connector/UrlUtils.kt'
  - 'packages/android/connector/src/main/java/app/quiltt/connector/QuilttConnectorWebView.kt'
  - 'packages/android/connector/src/test/java/app/quiltt/connector/UrlUtilsTest.kt'
  - 'packages/android/connector/src/test/java/app/quiltt/connector/UrlFixtures.kt'
  - 'packages/android/connector/src/test/java/app/quiltt/connector/QuilttConnectorWebViewTest.kt'
  - 'packages/ios/Sources/QuilttConnector/URLUtils.swift'
  - 'packages/ios/Sources/QuilttConnector/QuilttConnectorWebview.swift'
  - 'packages/ios/Tests/QuilttConnectorTests/URLUtilsTests.swift'
  - 'packages/ios/Tests/QuilttConnectorTests/URLFixtures.swift'
  - 'packages/ios/Tests/QuilttConnectorTests/QuilttConnectorWebViewTests.swift'
---

# Connector URL Encoding

The Connector sends OAuth, app launcher, and Navigate URLs percent-encoded zero or more times. A URL can itself carry URLs whose escapes belong to the inner one, such as a `redirect_uri` with its own query or a launcher URL's `next` parameter. Decoding a complete URL again moves the inner query parameters into the outer URL and breaks OAuth.

## Rules

- **A readable scheme means the URL is complete.** A value that starts with a scheme (`https:`, `myapp:`; `/^[a-z][a-z0-9+.-]*:/i`) is returned unchanged. Its escapes belong to its own components.
- **Strip whole layers only until the scheme is readable.** JS packages use `resolveEncodedUrl` and `hasUrlScheme` from `@quiltt/core/utils`; each native SDK exposes `resolveEncodedUrl` with the same semantics and a default limit of 3 layers. Components and event handlers must not decode a Connector URL themselves.
- **Fail closed.** Malformed escapes, invalid UTF-8, a layer that does not change the value, or no scheme within the limit resolve to `null`/`nil`; log it and use the original value. Never substitute replacement characters or decode partially. Android decodes UTF-8 itself because `Uri.decode` substitutes U+FFFD, and iOS uses `removingPercentEncoding`, which fails on malformed escapes.
- **Let the URL parser and builder handle their layers.** Reading a query value (`searchParams.get`, `getQueryParameter`) already removes one outer layer, and the builder (`URLSearchParams`, `appendQueryParameter`, `URLQueryItem`, `Uri.https`, `Uri.Builder`) encodes its input. Read once, resolve the value with `resolveEncodedUrl`, and pass the result to the builder; never decode a URL before parsing it or pass an encoded URL to a builder. On iOS, `URLComponents` leaves `+` unescaped and the Connector reads a bare `+` as a space, so escape `+` to `%2B` in `percentEncodedQuery`.
- **Keep the SDKs aligned.** A behavior change to resolving or building a URL lands on every platform in the same change, with the same test vectors.

## Test Vectors

Mirror the vectors in each language's fixture file (`tests/fixtures/urls.ts`, `url_fixtures.dart`, `UrlFixtures.kt`, `URLFixtures.swift`) and cover:

- Complete URLs with a nested `redirect_uri`, an encoded fragment, UTF-8, `%25`, lowercase escapes, a port, and a custom scheme resolve unchanged.
- The same URLs encoded one to three times resolve to the original; a fourth layer resolves to `null`/`nil`.
- Malformed escapes, invalid UTF-8 escapes, scheme-less values, and whitespace-only input resolve to `null`/`nil`.
- The resolved `redirect_uri` keeps its own query, and `state` keeps `+` and `=`.
- App launcher and Navigate URLs survive the Connector handoff at every supported encoding layer; a malformed launcher URL reaches the Connector as given.
