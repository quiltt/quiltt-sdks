---
description: 'Gradle build configuration conventions for the Android SDK, Capacitor Android, and Flutter example.'
applyTo: '**/*.gradle, **/*.gradle.kts, **/gradle.properties'
paths:
  - '**/*.gradle'
  - '**/*.gradle.kts'
  - '**/gradle.properties'
---

# Gradle

## Toolchain

- JDK 21 is required. CI uses `actions/setup-java` with Java 21.
- The Gradle wrapper is authoritative: `packages/android` uses 8.12.1; the Flutter example uses 8.14. Use each project's `./gradlew`; do not invoke a system Gradle.
- Do not upgrade Gradle, AGP, or the wrapper without a maintainer decision and a full build of every affected module.

## DSL Conventions

- `packages/android` uses Kotlin DSL (`build.gradle.kts`) with modules `:app`, `:connector`, and `:app_jetpack_compose`.
- `packages/capacitor/android` and `packages/flutter/example/android` use Groovy DSL (`build.gradle`).
- Keep plugin versions and dependency versions consistent with sibling modules; do not introduce a second version catalog or ad-hoc version constants.

## Do Not Edit

- `local.properties` (machine-specific, untracked)
- generated output under `build/`, `.gradle/`, `DerivedData/`, or `Pods/`
- checked-in wrapper binaries unless the wrapper version intentionally changes

## Validation

```bash
(cd packages/android && ./gradlew connector:assembleDebug)
(cd packages/android && ./gradlew connector:testDebugUnitTest)
```

Build the specific module you changed, then run the relevant tests. A root `./gradlew build` is slower and will not catch module-specific issues any better.

The Capacitor Android bridge is a library module with no Gradle wrapper of its own. Generate a host project from an example (`cd examples/capacitor-react && pnpm cap:add:android && pnpm cap:sync`), then build with that project's `./gradlew`.
