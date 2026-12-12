# Quiltt SDKs

[![Maintainability](https://qlty.sh/gh/quiltt/projects/quiltt-sdks/maintainability.svg)](https://qlty.sh/gh/quiltt/projects/quiltt-sdks) [![Code Coverage](https://qlty.sh/gh/quiltt/projects/quiltt-sdks/coverage.svg)](https://qlty.sh/gh/quiltt/projects/quiltt-sdks) [![Bundle Size](https://github.com/quiltt/quiltt-sdks/actions/workflows/bundlewatch.yml/badge.svg)](https://github.com/quiltt/quiltt-sdks/actions/workflows/bundlewatch.yml)

This repository is the unified home of Quiltt's SDKs, covering JavaScript/TypeScript, Android, Flutter, and iOS. All packages are versioned and released together.

## About Quiltt

Quiltt's unified API streamlines fintech application development by providing a single point of integration to multiple open banking data and enrichment providers. Our platform simplifies complex financial data workflows, enabling developers to focus on building exceptional user experiences.

## Platform Support

The CI matrix tests against the following versions. Update this table when changing the matrix in `.github/workflows/ci-*.yml`.

| Platform      | Minimum supported      | Latest tested    |
| ------------- | ---------------------- | ---------------- |
| Node.js       | 22                     | 26               |
| Android (JDK) | 17 (AGP 8.x minimum)   | 21 (current LTS) |
| Flutter       | 3.32.0 (Dart >= 3.8.0) | 3.41.6           |
| iOS           | 18.5                   | 18.5             |

## Getting Started

For comprehensive documentation including core concepts, guides, and API reference, visit [https://quiltt.dev](https://quiltt.dev).

Each package includes detailed setup instructions and examples. See the individual package READMEs below for specific implementation details:

**JavaScript / TypeScript:** [Core](packages/core#readme) · [React](packages/react#readme) · [Vue](packages/vue#readme) · [React Native](packages/react-native#readme) · [Capacitor](packages/capacitor#readme)

**Native Mobile:** [Android](packages/android#readme) · [Flutter](packages/flutter#readme) · [iOS](packages/ios#readme)

## Repository Docs

- [Architecture](docs/architecture.md)
- [Testing](docs/testing.md)
- [Agent Tooling](docs/agent-tooling.md)

## Examples

- [React + Next.js](examples/react-nextjs/README.md)
- [React Native + Expo](examples/react-native-expo/README.md)
- [Vue + Nuxt](examples/vue-nuxt/README.md)
- [Capacitor + React](examples/capacitor-react/README.md)
- [Capacitor + Vue](examples/capacitor-vue/README.md)

## Packages

### JavaScript / TypeScript

#### [@quiltt/core](packages/core#readme)

[![npm version](https://badge.fury.io/js/%40quiltt%2Fcore.svg)](https://badge.fury.io/js/%40quiltt%2Fcore)

The foundational package providing essential functionality for JavaScript-based Quiltt applications. Features include Auth API client, JWT handling, observables, storage management, timeout utilities, and comprehensive TypeScript types.

#### [@quiltt/react](packages/react#readme)

[![npm version](https://badge.fury.io/js/%40quiltt%2Freact.svg)](https://badge.fury.io/js/%40quiltt%2Freact)

React components and hooks for seamless Quiltt integration, built on a powerful Apollo-based GraphQL client. Includes providers, authentication hooks, and pre-built UI components.

#### [@quiltt/vue](packages/vue#readme)

[![npm version](https://badge.fury.io/js/%40quiltt%2Fvue.svg)](https://badge.fury.io/js/%40quiltt%2Fvue)

Vue 3 components and composables for integrating Quiltt Connector, including plugin-based session management and connector lifecycle utilities.

#### [@quiltt/react-native](packages/react-native#readme)

[![npm version](https://badge.fury.io/js/%40quiltt%2Freact-native.svg)](https://badge.fury.io/js/%40quiltt%2Freact-native)

Native components optimized for React Native and Expo applications, featuring the Quiltt Connector and mobile-specific utilities for financial data integration.

#### [@quiltt/capacitor](packages/capacitor#readme)

[![npm version](https://badge.fury.io/js/%40quiltt%2Fcapacitor.svg)](https://badge.fury.io/js/%40quiltt%2Fcapacitor)

Capacitor plugin and framework adapters for integrating Quiltt Connector in iOS and Android apps with native OAuth deep-link handling.

### Native Mobile

#### [Android SDK](packages/android#readme)

[![Maven Central](https://img.shields.io/maven-central/v/io.quiltt/connector)](https://search.maven.org/artifact/io.quiltt/connector)

Native Android SDK (Kotlin) for integrating Quiltt Connector. Supports View-based and Jetpack Compose layouts with App Links for OAuth deep-link handling. Requires Android API Level 26+.

#### [Flutter SDK](packages/flutter#readme)

[![pub package](https://img.shields.io/pub/v/quiltt_connector.svg)](https://pub.dev/packages/quiltt_connector)

Flutter SDK (Dart) providing a Widget for integrating Quiltt Connector into iOS and Android Flutter apps.

#### [iOS SDK](packages/ios#readme)

Native iOS SDK (Swift) for integrating Quiltt Connector via Swift Package Manager. Supports iOS 13+.

## Development

### Prerequisites

- Node.js
- pnpm

### Setup

```bash
# Install dependencies
pnpm install

# Build all packages
pnpm run build

# Start development mode
pnpm run dev
```

### Testing

This project uses Vitest for JavaScript unit testing, Playwright for web E2E testing, Maestro for React Native E2E testing, and platform-native toolchains for mobile packages.

#### Running Tests

```bash
# Run JS/TS unit tests with coverage
pnpm run test:unit

# Run unit tests for a single project (core, react, react-native, capacitor, vue)
pnpm run test:unit -- --project react
```

For web end-to-end tests, run Playwright from each example directory. Each line runs in a subshell
so the working directory is back at the repository root for the next one:

```bash
(cd examples/react-nextjs && pnpm run test:e2e)
(cd examples/vue-nuxt && pnpm run test:e2e)
(cd examples/capacitor-react && pnpm run test:e2e)
(cd examples/capacitor-vue && pnpm run test:e2e)
```

For platform-specific testing:

```bash
# Android — run from packages/android/
./gradlew connector:test

# Flutter — run from packages/flutter/
flutter test

# iOS — run from packages/ios/
swift test
```

#### Test Structure

- **Unit Tests (JS/TS)**: Located in `packages/<name>/tests/` with `.test.ts/.tsx` extensions
- **Web E2E Tests**: Playwright tests in `examples/react-nextjs/e2e/`, `examples/vue-nuxt/e2e/`, `examples/capacitor-react/e2e/`, and `examples/capacitor-vue/e2e/`
- **Mobile E2E Tests**: Maestro connector + OAuth callback flows in `examples/react-native-expo/maestro/` (run on both Android and iOS)
- **Android Tests**: JUnit tests in `packages/android/connector/src/test/`
- **Flutter Tests**: Dart tests in `packages/flutter/test/`
- **iOS Tests**: Swift tests in `packages/ios/Tests/`
- **Coverage**: Istanbul coverage reports generated in `coverage/` directory

#### Testing Stack

- **Vitest**: Fast unit test runner with native TypeScript support
- **Playwright**: Component and end-to-end testing for web examples
- **Maestro**: Black-box connector flow and OAuth callback E2E testing for React Native on Android and iOS
- **Testing Library**: React and React Native testing utilities
- **Happy DOM**: Lightweight DOM implementation for faster tests
- **Gradle / JUnit**: Android unit and instrumentation testing
- **Flutter Test**: Flutter/Dart testing
- **XCTest**: iOS testing

### Code Quality

```bash
# Lint all JS/TS packages
pnpm run lint

# Type checking
pnpm run typecheck

# Check dependency versions consistency
pnpm run check:packages

# Check agent instruction, skill, and symlink invariants
pnpm run check:agents
```

`check:packages` skips `examples/`: those apps are pinned by their own frameworks (Expo, Next.js, Nuxt) rather than released with the SDKs.

## Contributing

We welcome contributions from developers at all skill levels. Whether you're reporting bugs, proposing features, or contributing code, your involvement drives the improvement of these projects.

Please read our [Contributing Guidelines](CONTRIBUTING.md) and [Code of Conduct](CODE_OF_CONDUCT.md) for detailed information on how to get started. For information on creating releases and changesets, see our [Release Documentation](RELEASING.md).

## Publishing

All packages in this repository are released together at the same version:

1. **JS/TS packages** (`@quiltt/core`, `@quiltt/react`, etc.) are published to npm via Changesets
2. **Mobile packages** (Android, Flutter, iOS) are published to Maven Central, pub.dev, and GitHub Releases automatically when the JS packages release

```bash
# Create a changeset (only step needed for contributors)
pnpm changeset
```

Once a changeset is created and merged to the `main` branch, our automated release workflow handles versioning and publishing for all packages. For detailed information, see our [Release Documentation](RELEASING.md).

## License

This repository and all published packages are licensed under the MIT License. See the [LICENSE](LICENSE.md) file for details.

&nbsp;
