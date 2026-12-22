---
description: 'Dart and Flutter SDK conventions for the Flutter package and example app.'
applyTo: 'packages/flutter/**/*.dart'
paths:
  - 'packages/flutter/**/*.dart'
---

# Dart & Flutter

## Package Layout

- The package is `quiltt_connector`, defined in `packages/flutter/pubspec.yaml` (Dart >=3.8, Flutter >=3.32; CI pins Flutter 3.41.6).
- Public library entry points live directly in `packages/flutter/lib/`. Platform-specific implementations live in `lib/src/platform/`.
- Keep the platform interface pattern: `quiltt_platform_interface.dart` with conditional web and mobile implementations. Do not import `dart:html`, `dart:js_interop`, or native plugins from shared code.

## Conventions

- `snake_case` for files and directories: `quiltt_connector.dart`, `telemetry_utils.dart`.
- Follow `flutter_lints` from `analysis_options.yaml`; fix analyzer findings instead of suppressing them.
- Keep the connector lifecycle contract (events, callbacks, URL trust checks, telemetry) aligned with the other SDKs.
- Native SDKs do not share source. A helper that mirrors one in another SDK keeps the same name, semantics, and tests.
- Public library members use `///` doc comments written in prose, matching the surrounding file; `//` carries why notes.
- Widgets stay small and composable; extract reusable behavior into functions or classes rather than duplicating it across web and mobile paths.
- Running tests may update `pubspec.lock`; restore it if the change is incidental.

## Validation

```bash
cd packages/flutter
flutter analyze
dart format .
flutter test --coverage
```

- Integration tests live in `packages/flutter/example/integration_test/` and run from the example directory.

## Example App

- `packages/flutter/example/` is an integration harness. Keep it working when package APIs change.
- The Android example uses its own Gradle wrapper (8.14) and Groovy DSL; see [gradle.instructions.md](gradle.instructions.md).
