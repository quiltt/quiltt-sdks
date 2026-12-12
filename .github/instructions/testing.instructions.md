---
description: 'Testing strategy and rules for JS unit tests, web E2E, mobile E2E, and native test suites.'
applyTo: 'packages/*/tests/**, packages/*/**/*.test.ts, packages/*/**/*.test.tsx, examples/*/e2e/**, examples/*/maestro/**, packages/flutter/test/**, packages/flutter/example/integration_test/**, packages/android/**/src/test/**, packages/android/**/src/androidTest/**, packages/ios/Tests/**'
paths:
  - 'packages/*/tests/**'
  - 'packages/*/**/*.test.ts'
  - 'packages/*/**/*.test.tsx'
  - 'examples/*/e2e/**'
  - 'examples/*/maestro/**'
  - 'packages/flutter/test/**'
  - 'packages/flutter/example/integration_test/**'
  - 'packages/android/**/src/test/**'
  - 'packages/android/**/src/androidTest/**'
  - 'packages/ios/Tests/**'
---

# Testing

[docs/testing.md](../../docs/testing.md) is the source of truth for the full matrix, CI workflows, and native coverage caveats. This file covers the rules for editing tests.

## Layering

- **JS unit**: Vitest projects in `packages/<pkg>/tests/`, mirroring `src/`. Use Testing Library for React and React Native, Happy DOM for web packages, and the Vitest `react-native` project for RN.
- **Web E2E**: Playwright in each example's `e2e/` directory.
- **React Native E2E**: Maestro flows in `examples/react-native-expo/maestro/`.
- **Capacitor native E2E**: Maestro flows in `examples/capacitor-e2e/maestro/`, run against the Capacitor React and Vue examples.
- **Native SDKs**: JUnit/Robolectric (Android), `flutter test` (Flutter), XCTest (iOS).

## Rules

- Run the smallest relevant suite for the change, then widen only when the targeted result requires it.
- Do not add a new test framework, assertion library, or coverage tool; use what the repo already configures.
- Never weaken, skip, or delete a test to make a change pass. Update the test when behavior intentionally changes.
- Prefer assertions on stable host surfaces (container IDs, callback signals, event names) over WebView-internal DOM details.
- Keep timeouts explicit and bounded. A retry belongs at a known flaky boundary, not as a catch-all.
- Tests must not require real credentials. When a suite needs secrets, skip explicitly rather than failing or faking a pass.
- Keep tests deterministic: no real network, clocks, or ambient machine state. Mock at the existing seams.

## Commands

```bash
pnpm vitest run --project <core|react|react-native|capacitor|vue> [path]
pnpm test:unit
(cd examples/react-nextjs && pnpm test:e2e)
(cd packages/android && ./gradlew connector:testDebugUnitTest)
(cd packages/flutter && flutter test --coverage)
(cd packages/ios && swift test --enable-code-coverage)
```
