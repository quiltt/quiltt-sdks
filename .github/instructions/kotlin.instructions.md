---
description: 'Kotlin and Java conventions for the Android SDK and Capacitor Android bridge.'
applyTo: 'packages/android/**/*.kt, packages/android/**/*.java, packages/capacitor/android/**/*.kt, packages/capacitor/android/**/*.java, packages/flutter/example/android/**/*.kt, packages/flutter/example/android/**/*.java'
paths:
  - 'packages/android/**/*.kt'
  - 'packages/android/**/*.java'
  - 'packages/capacitor/android/**/*.kt'
  - 'packages/capacitor/android/**/*.java'
  - 'packages/flutter/example/android/**/*.kt'
  - 'packages/flutter/example/android/**/*.java'
---

# Kotlin & Android

## Modules

- `packages/android` is a multi-module Gradle build: `:connector` is the published SDK, `:app` and `:app_jetpack_compose` are example apps.
- `packages/capacitor/android` is the Capacitor bridge. Keep its behavior aligned with the Capacitor web and iOS implementations.
- The connector's public API lives under `connector/src/main/java/app/quiltt/connector/`. Do not leak example-app code into it.

## Conventions

- PascalCase for class files: `QuilttConnector.kt`, `AuthApi.java`.
- Keep the connector lifecycle contract (events, callbacks, URL trust checks, telemetry) aligned with the other SDKs.
- Document shared helpers with KDoc: a summary sentence, then `@param name description` for each parameter and `@return` when it adds information. Mirror the wording of the iOS and Dart counterparts.
- Native SDKs do not share source. A helper that mirrors one in another SDK keeps the same name, semantics, and tests.
- Use the Gradle wrapper; do not invoke a system Gradle.
- JDK 21 is required (see [`.tool-versions`](../../.tool-versions)).
- Do not edit `local.properties`, generated build output, or `android/.gradle/`.

## Validation

```bash
cd packages/android
./gradlew connector:assembleDebug
./gradlew connector:testDebugUnitTest
./gradlew connector:connectedAndroidTest
```

- Unit tests use JUnit and Robolectric under `connector/src/test/`.
- Instrumentation/E2E tests use `app/src/androidTest/` and `connector/src/androidTest/`.
- Coverage report: `./gradlew connector:createDebugUnitTestCoverageReport`.
- The example app builds with `./gradlew app:assembleDebug`; the Compose example uses `:app_jetpack_compose`.
