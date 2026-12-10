# @quiltt/react-native

[![npm version](https://badge.fury.io/js/@quiltt%2Freact-native.svg)](https://badge.fury.io/js/@quiltt%2Freact-native)
[![CI](https://github.com/quiltt/quiltt-sdks/actions/workflows/ci-js.yml/badge.svg?branch=main)](https://github.com/quiltt/quiltt-sdks/actions/workflows/ci-js.yml)
[![npm unpacked size](https://img.shields.io/npm/unpacked-size/@quiltt/react-native)](https://www.npmjs.com/package/@quiltt/react-native)
[![npm bundle size](https://img.shields.io/bundlephobia/minzip/@quiltt/react-native)](https://bundlephobia.com/package/@quiltt/react-native)

`@quiltt/react-native` provides React Native Components for integrating Quiltt Connector into React Native and Expo applications.

For general project information and contributing guidelines, see the [main repository README](../../README.md).

## Installation

`@quiltt/react-native` depends on `react` and `react-native`, and expects `react-native-webview` and `react-native-safe-area-context` as peer dependencies. Both peers contain native code, so your app must list them in its own `package.json` for autolinking to pick them up.

Most apps already have `react-native-safe-area-context` (React Navigation requires it), so in practice most apps only need to add `react-native-webview`.

### Expo

```shell
npx expo install @quiltt/react-native react-native-webview react-native-safe-area-context
```

When using `pnpm` in an Expo app, add `node-linker=hoisted` to your `.npmrc` first.

### Bare React Native

With `npm`:

```shell
npm install @quiltt/react-native react-native-webview react-native-safe-area-context
cd ios && pod install
```

With `yarn`:

```shell
yarn add @quiltt/react-native react-native-webview react-native-safe-area-context
cd ios && pod install
```

With `pnpm`:

```shell
pnpm add @quiltt/react-native react-native-webview react-native-safe-area-context
cd ios && pod install
```

## Documentation

For full SDK documentation and more code examples, see the Connector [React Native guide](https://www.quiltt.dev/connector/sdk/react-native).

### QuilttConnector

Launch the [Quiltt Connector](https://www.quiltt.dev/connector) in a webview.

`@quiltt/react-native` does not ship with a navigation library, so you might want to navigate to a new "page" when using QuilttConnector.

For better tree-shaking, you can import components from subpaths:

```tsx
import { QuilttConnector } from '@quiltt/react-native/components'
```

#### Example

```tsx
import { QuilttProvider, QuilttConnector } from '@quiltt/react-native'
import type { ConnectorSDKCallbackMetadata } from '@quiltt/react-native'

export const App = () => {
  // See: https://www.quiltt.dev/authentication/issuing-session-tokens
  const sessionToken = 'YOUR_SESSION_TOKEN_FROM_SERVER'

  // Use a universal link (iOS) or app link (Android) to redirect back to your app
  const appLauncherUrl = 'https://myapp.com/my_universal_link'

  const handleExitSuccess = (metadata: ConnectorSDKCallbackMetadata) => {
    console.log('Successfully created connection!', {
      connectionId: metadata.connectionId,
    })
  }

  return (
    <QuilttProvider token={sessionToken}>
      <QuilttConnector
        connectorId="YOUR_CONNECTOR_ID"
        appLauncherUrl={appLauncherUrl}
        themeMode="auto"

        // Supported callbacks: onLoad, onEvent, onExit, onExitSuccess, onExitAbort, onExitError
        onExitSuccess={handleExitSuccess}
      />
    </QuilttProvider>
  )
}

export default App
```

### Handling OAuth App Links

When users authenticate with a financial institution, OAuth may open in an external browser and then return to your app through the `appLauncherUrl` you configured. That link only brings the user back to your app: the Connector learns from the Quiltt server that the bank step finished, so you don't need to forward the URL or call `handleOAuthCallback`.

Keep the screen that hosts `QuilttConnector` mounted while the link opens. Do not navigate away from it or remount it in response to the link, or the in-progress connection is lost.

**Platform Note:** Where the bank's OAuth page opens varies. On **Android** it typically opens in an external browser; on **iOS** it may stay in the app's WebView, open an in-app Safari view, or hand off to the Safari app, depending on the institution's flow.

Your app must be configured to open `appLauncherUrl` as a Universal Link (iOS) or App Link (Android). See the [React Native Linking documentation](https://reactnative.dev/docs/linking).

#### Supported callbacks

`@quiltt/react-native` invokes `onLoad`, `onEvent`, `onExit`, `onExitSuccess`, `onExitAbort`, and `onExitError`. It does not invoke `onOpen`. See the [JavaScript API callbacks](https://www.quiltt.dev/connector/javascript#callbacks) for the event behind each callback and the metadata it carries.

## Typescript support

`@quiltt/react-native` is written in TypeScript and ships with complete type definitions. Since it re-exports all functionality from `@quiltt/core` and `@quiltt/react`, you have access to all types from those packages as well. This means you only need to import from `@quiltt/react-native` to get full TypeScript support for the entire Quiltt SDK.

## License

This project is licensed under the terms of the MIT license. See the [LICENSE](LICENSE.md) file for more information.

## Contributing

For information on how to contribute to this project, please refer to the [repository contributing guidelines](../../CONTRIBUTING.md).

## Related Packages

- [`@quiltt/core`](../core#readme) - Essential functionality and types
- [`@quiltt/react`](../react#readme) - React components and hooks
- [`@quiltt/vue`](../vue#readme) - Vue 3 components and composables
- [`@quiltt/capacitor`](../capacitor#readme) - Capacitor plugin and mobile framework adapters
