---
description: 'Swift and iOS SDK conventions for the SPM package and Capacitor iOS bridge.'
applyTo: '**/*.swift'
paths:
  - '**/*.swift'
---

# Swift & iOS

## Package Layout

- The Swift package is defined by the root [`Package.swift`](../../Package.swift): Swift tools 5.9, iOS 13+, macOS 10.15+.
- Library sources live in `packages/ios/Sources/QuilttConnector/`; XCTest targets live in `packages/ios/Tests/QuilttConnectorTests/`.
- The Capacitor bridge lives under `packages/capacitor/ios/Sources/`. Keep its behavior aligned with the Swift SDK and the web fallback.

## Conventions

- PascalCase for types and camelCase for files: `QuilttConnector.swift`, `tokenStorage.swift`.
- Public API needs doc comments; internal helpers do not.
- Keep the connector lifecycle contract (events, callbacks, URL trust checks, telemetry) aligned with the other SDKs.
- Do not edit generated output (`.build/`, `DerivedData/`, `Pods/`).
- SwiftLint is pinned in [`.tool-versions`](../../.tool-versions) but there is no repo config; do not add rules or config without a maintainer decision.

## Validation

```bash
cd packages/ios
swift build
swift test --enable-code-coverage
```

- SwiftPM finds the root package from `packages/ios`, so run the commands from there.
- Use the `ios-simulator` skill for simulator lifecycle, permissions, deep links, screenshots, and logs.
- UI tests live in `packages/ios/ExampleSwiftUI/ExampleSwiftUIUITests/`.
