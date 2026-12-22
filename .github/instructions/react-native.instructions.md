---
description: 'React Native SDK conventions, native bridge behavior, and mobile E2E expectations.'
applyTo: 'packages/react-native/**, examples/react-native-expo/**'
paths:
  - 'packages/react-native/**'
  - 'examples/react-native-expo/**'
---

# React Native

## Platform Rules

- Target React Native and Expo only. Do not use DOM or browser globals; use React Native primitives and `Platform` guards.
- The package peers on `react-native-webview`, `react-native-url-polyfill`, `react-native-safe-area-context`, and `base-64`. Use those dependencies rather than adding replacements.
- Keep the Android safe-area handling in `AndroidSafeAreaView`; do not special-case platform layout in every screen.

## Connector Behavior

- Keep `packages/react-native` a thin wrapper over `@quiltt/react`. Re-export hooks from the React package instead of forking them.
- Treat `isTrustedQuilltUrl` as a security boundary for the WebView. Do not bypass it, and keep URL handling in the established helpers: `resolveEncodedUrl` from `@quiltt/core/utils`, `normalizeUrlEncoding`, and the `react-native-url-polyfill` URL. Follow [connector-urls.instructions.md](connector-urls.instructions.md).
- Preserve the connector lifecycle contract: startup timeout, error screens, retry/overlay behavior, and callback event names must match the other SDKs.
- Deep links and OAuth callbacks use `Linking`; do not assume a browser tab is available.

## Tests

- Unit tests use the Vitest `react-native` project with `vitest-react-native` and React Native Testing Library in `packages/react-native/tests/`.
- The example app has Maestro flows in `examples/react-native-expo/maestro/` for the connector and OAuth callback.
- Build the example with `pnpm build:ios` or `pnpm build:android`, then `maestro test maestro`.
- Do not replace black-box Maestro coverage with WebView-internal assertions.

## Commands

```bash
pnpm vitest run --project react-native [path]
pnpm --filter @quiltt/react-native build
pnpm --filter @quiltt/react-native typecheck
```

The scoped rules in this file take precedence over generic React Native guidance.
