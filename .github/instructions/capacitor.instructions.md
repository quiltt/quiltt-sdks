---
description: 'Capacitor plugin conventions for the JS API, web fallback, native bridges, and example apps.'
applyTo: 'packages/capacitor/**, examples/capacitor-react/**, examples/capacitor-vue/**, examples/capacitor-e2e/**, examples/capacitor-popup-probe/**'
paths:
  - 'packages/capacitor/**'
  - 'examples/capacitor-react/**'
  - 'examples/capacitor-vue/**'
  - 'examples/capacitor-e2e/**'
  - 'examples/capacitor-popup-probe/**'
---

# Capacitor

## Plugin Contract

- `src/definitions.ts` is the public plugin interface. Keep method names, option shapes, event names, and JSDoc in sync with the native implementations.
- `src/web.ts` is the browser fallback. It must satisfy the same contract as iOS and Android; do not leave a method unimplemented on web.
- Native bridges live in `ios/Sources/` and `android/src/main/`. Keep their behavior aligned with the web implementation and with the other SDKs.
- The React and Vue adapters (`src/components/react`, `src/components/vue`, `src/react.ts`, `src/vue.ts`) stay thin over the plugin and the framework packages.

## OAuth and Deep Links

- `openUrl` hands off to the system browser; `getAppLauncherUrl` and the `deepLink` listener handle the return path.
- On web, use `window.open` with `noopener,noreferrer` and read OAuth parameters from the current URL.
- Keep Universal Link / App Link configuration in the native projects; do not hardcode callback URLs in shared code.

## Tests and Builds

- Unit tests use the Vitest `capacitor` project.
- Web E2E uses Playwright in `examples/capacitor-react/e2e/` and `examples/capacitor-vue/e2e/`.
- Native E2E uses the Maestro harness in `examples/capacitor-e2e/` against both example apps on Android and iOS.
- Build the JS bundle with Bunchee: `pnpm --filter @quiltt/capacitor build`.
- `pnpm --filter @quiltt/capacitor verify:web` verifies the web build.
- The `verify:ios` and `verify:android` scripts expect a generated native host project and the platform toolchains. The supported native path in CI is the Capacitor E2E workflow, which builds the example apps and runs the Maestro harness in [`examples/capacitor-e2e/`](../../examples/capacitor-e2e/).
