# @quiltt/capacitor

[![npm version](https://badge.fury.io/js/@quiltt%2Fcapacitor.svg)](https://badge.fury.io/js/@quiltt%2Fcapacitor)
[![CI](https://github.com/quiltt/quiltt-sdks/actions/workflows/ci-js.yml/badge.svg?branch=main)](https://github.com/quiltt/quiltt-sdks/actions/workflows/ci-js.yml)
[![npm unpacked size](https://img.shields.io/npm/unpacked-size/@quiltt/capacitor)](https://www.npmjs.com/package/@quiltt/capacitor)
[![npm bundle size](https://img.shields.io/bundlephobia/minzip/@quiltt/capacitor)](https://bundlephobia.com/package/@quiltt/capacitor)

Quiltt Connector SDK for Capacitor and Ionic apps on iOS, Android, and web.

| Import                    | Use Case                                         |
| ------------------------- | ------------------------------------------------ |
| `@quiltt/capacitor`       | Any framework (Vue, Angular, Svelte, vanilla JS) |
| `@quiltt/capacitor/vue`   | Vue 3 components and composables                 |
| `@quiltt/capacitor/react` | React components and hooks                       |

## Installation

```shell
npm install @quiltt/capacitor
npx cap sync
```

## Deep Link Configuration

OAuth bank authentication redirects the user back to your app through the `appLauncherUrl`
(`app-launcher-url`) you pass to the Quiltt components. For production Environments, this must be an
`https://` URL that is a valid Universal Link (iOS) or App Link (Android) for your app, such as
`https://app.example.com/quiltt/callback`.

**iOS** — In Xcode, add the Associated Domains capability with an `applinks:app.example.com`
entry, and host an `apple-app-site-association` file at
`https://app.example.com/.well-known/apple-app-site-association`.

**Android** — Add an `<intent-filter android:autoVerify="true">` to `AndroidManifest.xml`:

```xml
<intent-filter android:autoVerify="true">
  <action android:name="android.intent.action.VIEW" />
  <category android:name="android.intent.category.DEFAULT" />
  <category android:name="android.intent.category.BROWSABLE" />
  <data android:scheme="https" android:host="app.example.com" />
</intent-filter>
```

Host `assetlinks.json` at `https://app.example.com/.well-known/assetlinks.json`. See Capacitor's
[Deep Links guide](https://capacitorjs.com/docs/guides/deep-links).

The Capacitor components listen for the incoming app link themselves, so you don't need to forward
it. Keep the screen that hosts `QuilttConnector` mounted while the link opens: navigating away from
or remounting it loses the in-progress connection.

## Vue 3

```shell
npm install @quiltt/capacitor @quiltt/vue vue
```

```typescript
// main.ts
import { createApp } from 'vue'
import { QuilttPlugin } from '@quiltt/capacitor/vue'

createApp(App).use(QuilttPlugin).mount('#app')
```

```vue
<script setup lang="ts">
import { QuilttConnector } from '@quiltt/capacitor/vue'
</script>

<template>
  <QuilttConnector
    connector-id="YOUR_CONNECTOR_ID"
    app-launcher-url="https://app.example.com/quiltt/callback"
    @exit-success="(m) => console.log('Connected:', m.connectionId)"
    style="width: 100%; height: 100vh"
  />
</template>
```

For modal-based connection:

```vue
<QuilttButton connector-id="YOUR_CONNECTOR_ID" @exit-success="handleSuccess">
  Add Bank Account
</QuilttButton>
```

## React

```shell
npm install @quiltt/capacitor @quiltt/react react react-dom
```

```tsx
import { QuilttProvider, QuilttConnector } from '@quiltt/capacitor/react'

export const App = () => (
  <QuilttProvider token="YOUR_SESSION_TOKEN">
    <QuilttConnector
      connectorId="YOUR_CONNECTOR_ID"
      appLauncherUrl="https://app.example.com/quiltt/callback"
      onExitSuccess={(m) => console.log('Connected:', m.connectionId)}
      style={{ flex: 1 }}
    />
  </QuilttProvider>
)
```

OAuth is handled automatically: bank authentication opens in the system browser and the app link
returns the user to the app, where the Connector completes the flow with the Quiltt server. Keep the
Connector mounted while the link opens.

For modal-based connection:

```tsx
<QuilttButton connectorId="YOUR_CONNECTOR_ID" onExitSuccess={handleSuccess}>
  Add Account
</QuilttButton>
```

## Other Frameworks

Use the native plugin directly with Angular, Svelte, or vanilla JS:

```typescript
import { QuilttConnector } from '@quiltt/capacitor'

// Open a URL in the system browser
await QuilttConnector.openUrl({ url: 'https://...' })
```

When you use the framework components, OAuth app links are handled for you. If you build your own
integration on the plugin, subscribe to `'deepLink'` events with `addListener` or check
`getAppLauncherUrl()` to detect the return, and keep the Connector mounted.

## Reconnection

Pass a `connectionId` / `connection-id` to reconnect an existing connection:

```tsx
<QuilttConnector connectionId="YOUR_EXISTING_CONNECTION_ID" ... />
```

## API Reference

### Native Plugin

```typescript
import { QuilttConnector } from '@quiltt/capacitor'
```

| Method                              | Description                           |
| ----------------------------------- | ------------------------------------- |
| `openUrl({ url })`                  | Opens URL in system browser           |
| `getAppLauncherUrl()`               | Returns the app launcher URL as a deep-link event (`{ url }`) |
| `addListener('deepLink', callback)` | Listens for deep link callbacks       |
| `removeAllListeners()`              | Removes all event listeners           |

### Component Props

| Prop             | Type                 | Description                                                    |
| ---------------- | -------------------- | -------------------------------------------------------------- |
| `connectorId`    | `string`             | **Required.** Quiltt Connector ID                              |
| `connectionId`   | `string`             | Existing connection ID for reconnection                        |
| `institution`    | `string`             | Pre-select an institution                                      |
| `themeMode`      | `string`             | Connector UI theme mode (`'light'`, `'dark'`, `'auto'`)       |
| `appLauncherUrl` | `string`             | App launcher URL (Universal Link/App Link) that returns users to your app after OAuth |
| `onLoad`         | `(metadata) => void` | Connector loaded                                               |
| `onExitSuccess`  | `(metadata) => void` | Connection successful                                          |
| `onExitAbort`    | `(metadata) => void` | User cancelled                                                 |
| `onExitError`    | `(metadata) => void` | Error occurred                                                 |

See the [JavaScript API callbacks](https://www.quiltt.dev/connector/javascript#callbacks) for the event behind each callback and the metadata it carries.

### Re-exports

`@quiltt/capacitor/react` re-exports everything from `@quiltt/react`:

- Components: `QuilttProvider`, `QuilttButton`, `QuilttContainer`
- Hooks: `useQuilttSession`, `useQuilttConnector`, `useQuilttClient`
- Apollo Client: `useQuery`, `useMutation`, `gql`

`@quiltt/capacitor/vue` re-exports everything from `@quiltt/vue`.

## Troubleshooting

### OAuth redirects not working

- Verify `appLauncherUrl` is a Universal Link or App Link that opens your app
- Run `npx cap sync` after configuration changes

### Blank screen after bank auth

- Check browser console for errors
- Verify your Connector ID

## Resources

- [Capacitor SDK Guide](https://www.quiltt.dev/connector/sdk/capacitor)
- [Issuing Session Tokens](https://www.quiltt.dev/authentication/issuing-session-tokens)
- [Connector Configuration](https://www.quiltt.dev/connector)
- [Capacitor React Example](../../examples/capacitor-react/README.md)
- [Capacitor Vue Example](../../examples/capacitor-vue/README.md)

## License

This project is licensed under the terms of the MIT license. See the [LICENSE](LICENSE.md) file for more information.
