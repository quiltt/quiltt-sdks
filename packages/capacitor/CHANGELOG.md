# @quiltt/capacitor

## 6.4.2

### Patch Changes

- Updated dependencies [[`d7fdcd9`](https://github.com/quiltt/quiltt-sdks/commit/d7fdcd9560e2abad332d79bb3f2531e55692f69a), [`7995b31`](https://github.com/quiltt/quiltt-sdks/commit/7995b312217d3ab9b37ae2617f8157cba3c293f7)]:
  - @quiltt/core@6.4.2
  - @quiltt/react@6.4.2
  - @quiltt/vue@6.4.2

## 6.4.1

### Patch Changes

- [#662](https://github.com/quiltt/quiltt-sdks/pull/662) [`416b954`](https://github.com/quiltt/quiltt-sdks/commit/416b9544ebb2915362ee46929d0df8a972bd3461) Thanks [@zubairaziz](https://github.com/zubairaziz)! - Fix OAuth and app launcher URLs losing nested parameters when an SDK decoded them more than once

  - **Fixed** — `@quiltt/react-native`, `@quiltt/flutter` and `@quiltt/capacitor` open a bank's OAuth URL exactly as the Connector sent it, so a parameter inside a nested `redirect_uri` no longer moves into the outer URL. Flutter mishandled the format the Connector uses for MX OAuth.
  - **Fixed** — An app launcher URL whose query carries escaped values now reaches the Connector intact on every platform, and on iOS a `+` in it is no longer read as a space.
  - **Fixed** — `@quiltt/capacitor` passes OAuth callback parameters such as `state` to the Connector without decoding their escaped characters.
  - **Fixed** — `@quiltt/android` no longer opens a Navigate URL with a malformed escape after substituting replacement characters for it.
  - **Added** — `@quiltt/core/utils` exports `resolveEncodedUrl` and `hasUrlScheme`, which `@quiltt/react-native` and `@quiltt/capacitor` now share.

- Updated dependencies [[`416b954`](https://github.com/quiltt/quiltt-sdks/commit/416b9544ebb2915362ee46929d0df8a972bd3461)]:
  - @quiltt/core@6.4.1
  - @quiltt/react@6.4.1
  - @quiltt/vue@6.4.1

## 6.4.0

### Patch Changes

- [#653](https://github.com/quiltt/quiltt-sdks/pull/653) [`d58a36a`](https://github.com/quiltt/quiltt-sdks/commit/d58a36a747b2aa2c209d948a012dc9fc60f11489) Thanks [@zubairaziz](https://github.com/zubairaziz)! - Surface why the Connector could not open an institution in `onExitError` metadata on mobile. `metadata.error` now carries `{ code, message }` from the Connector's `errorCode` (`feature_not_enabled`, `institution_unresolvable`), keeps codes it does not know, defers to a startup `reason` when both are present, and maps startup reasons to timeout and load-failure messages. `ConnectorSDKCallbackError.code` in `@quiltt/core` now accepts these codes and any other string, and `getConnectorSDKErrorMessage` maps an error code to its message.

- Updated dependencies [[`d58a36a`](https://github.com/quiltt/quiltt-sdks/commit/d58a36a747b2aa2c209d948a012dc9fc60f11489), [`5fece66`](https://github.com/quiltt/quiltt-sdks/commit/5fece66e9052730e4051da16512c6b94c5daa461), [`c293435`](https://github.com/quiltt/quiltt-sdks/commit/c293435f44987827022dcf1c77934ec60741ddf8)]:
  - @quiltt/core@6.4.0
  - @quiltt/react@6.4.0
  - @quiltt/vue@6.4.0

## 6.3.3

### Patch Changes

- [#623](https://github.com/quiltt/quiltt-sdks/pull/623) [`7c32bb9`](https://github.com/quiltt/quiltt-sdks/commit/7c32bb9f17cc7bffe5fb3763dabc40e878c0d35c) Thanks [@zubairaziz](https://github.com/zubairaziz)! - Fix the Capacitor `QuilttConnector` ignoring `token`, `connectionId`, and `institution` in the React and Vue components. The Connector reads these from an `Options` message, not from the iframe URL, so the components now send all three once it loads, as the other SDKs do: the session authenticates the Connector, Connect starts on the requested institution, and Reconnect starts for the given Connection

- [#635](https://github.com/quiltt/quiltt-sdks/pull/635) [`394eac8`](https://github.com/quiltt/quiltt-sdks/commit/394eac893020db893f7decc2046b29d126f693f1) Thanks [@zubairaziz](https://github.com/zubairaziz)! - Keep the Capacitor `QuilttConnector` in step with the session after the Connector loads, in the React and Vue components. A token that arrives or changes later now reaches the Connector, ending the session signs the Connector out, and a new `connectionId` or `institution` applies without reloading it. The session token no longer appears in the iframe URL, and each component ignores messages from other Connector frames on the page

- [#626](https://github.com/quiltt/quiltt-sdks/pull/626) [`4973841`](https://github.com/quiltt/quiltt-sdks/commit/4973841e3f6389d3a298fb4a7367c281d8bf385c) Thanks [@zubairaziz](https://github.com/zubairaziz)! - Tidy the declared dependencies across the JS SDKs. `@quiltt/core` drops the unused `braces` dependency and `@types/react` devDependency, and `@quiltt/vue` drops the unused `@vueuse/core` dependency and `@wry/equality` peer. `@quiltt/react` drops its unused `react-dom` peer and declares Apollo's required `graphql` and `rxjs` peers to match `@quiltt/vue`, and `@quiltt/capacitor` drops its unused optional `react-dom` peer. In `@quiltt/react-native`, error reporting now loads Honeybadger lazily and only when `HONEYBADGER_API_KEY_REACT_NATIVE` is configured, so apps that do not report errors no longer initialize it.

- Updated dependencies [[`8b8ca40`](https://github.com/quiltt/quiltt-sdks/commit/8b8ca409a3b0fda46897b2d1ddbed7141b4fa417), [`fc3d816`](https://github.com/quiltt/quiltt-sdks/commit/fc3d8165c8a9b51ea7bb54b61b6d721485d42d4c), [`4973841`](https://github.com/quiltt/quiltt-sdks/commit/4973841e3f6389d3a298fb4a7367c281d8bf385c), [`399d4fc`](https://github.com/quiltt/quiltt-sdks/commit/399d4fc2bee75c7508b687c6d84e19c037a2cab0), [`bb3e086`](https://github.com/quiltt/quiltt-sdks/commit/bb3e086f5bcd0fa09bc90ef340285e5b43b96208), [`4973841`](https://github.com/quiltt/quiltt-sdks/commit/4973841e3f6389d3a298fb4a7367c281d8bf385c)]:
  - @quiltt/vue@6.3.3
  - @quiltt/react@6.3.3

## 6.3.2

### Patch Changes

- [#617](https://github.com/quiltt/quiltt-sdks/pull/617) [`2240321`](https://github.com/quiltt/quiltt-sdks/commit/2240321e7a5be710d6557a02da6cc6b22af1c491) Thanks [@zubairaziz](https://github.com/zubairaziz)! - Deprecate the `onOpen` prop on the `@quiltt/react-native` and `@quiltt/capacitor` Connector components. Neither component ever invoked it; it is still accepted so existing code keeps compiling, and will be removed in the next major release. Use `onLoad` instead.

  Deprecate `handleOAuthCallback` on both Connector handles: OAuth completes without it as long as the hosting screen stays mounted, and the method is retained only for compatibility.

- [#617](https://github.com/quiltt/quiltt-sdks/pull/617) [`2240321`](https://github.com/quiltt/quiltt-sdks/commit/2240321e7a5be710d6557a02da6cc6b22af1c491) Thanks [@zubairaziz](https://github.com/zubairaziz)! - Align Connector documentation with SDK behaviour. The `themeMode` JSDoc now states that an unset value falls back to the Dashboard default and then `light`, rather than claiming `light` is the default.

  Correct the OAuth app-link guidance in the React Native, Vue, and Capacitor READMEs: the returning app link needs no forwarding, and the Connector must stay mounted while it opens. Fix the Flutter README examples, which called an undefined `_setConnectionId`, and list the callbacks each mobile SDK actually supports.

- [#617](https://github.com/quiltt/quiltt-sdks/pull/617) [`2240321`](https://github.com/quiltt/quiltt-sdks/commit/2240321e7a5be710d6557a02da6cc6b22af1c491) Thanks [@zubairaziz](https://github.com/zubairaziz)! - Include the native iOS plugin in Capacitor 8 apps that use Swift Package Manager. `@quiltt/capacitor` now ships a `Package.swift` at the package root named `QuilttCapacitor`, which is where and what `cap sync` looks for. Previously the plugin was left out of the app, so opening OAuth in the browser and receiving the app link back failed on iOS. The unusable `QuilttConnector/Package.swift` is removed.

- Updated dependencies [[`2240321`](https://github.com/quiltt/quiltt-sdks/commit/2240321e7a5be710d6557a02da6cc6b22af1c491)]:
  - @quiltt/react@6.3.2
  - @quiltt/vue@6.3.2

## 6.3.1

### Patch Changes

- Updated dependencies []:
  - @quiltt/react@6.3.1
  - @quiltt/vue@6.3.1

## 6.3.0

### Patch Changes

- Updated dependencies []:
  - @quiltt/react@6.3.0
  - @quiltt/vue@6.3.0

## 6.2.0

### Patch Changes

- Updated dependencies [[`4d54ff7`](https://github.com/quiltt/quiltt-sdks/commit/4d54ff78df69cb7eb6e83edd7500ab1669d085b3)]:
  - @quiltt/react@6.2.0
  - @quiltt/vue@6.2.0

## 6.1.6

### Patch Changes

- Updated dependencies []:
  - @quiltt/react@6.1.6
  - @quiltt/vue@6.1.6

## 6.1.5

### Patch Changes

- Updated dependencies [[`eac5d2a`](https://github.com/quiltt/quiltt-sdks/commit/eac5d2a5b0ac26728b40131e8b755e623fbb5fc3)]:
  - @quiltt/react@6.1.5
  - @quiltt/vue@6.1.5

## 6.1.4

### Patch Changes

- [#560](https://github.com/quiltt/quiltt-sdks/pull/560) [`e7732ff`](https://github.com/quiltt/quiltt-sdks/commit/e7732ff15ffef69dd3c81dd5e1167f9e151ddb5b) Thanks [@sirwolfgang](https://github.com/sirwolfgang)! - Configure each service origin explicitly, and refuse a base URL outside Quiltt.

  - **Fixed** — the Connector host is built from `connectorId`, so an ID containing a `/` or `?` could point the iframe or WebView, and the session token in its URL, at another host. `@quiltt/capacitor` and `@quiltt/react-native` now refuse an ID that does not resolve to a Quiltt host, and report an error instead of loading.
  - **Fixed** — `isTrustedQuilttUrl` read some URLs differently than a browser does, so a host it accepted was not always the host that got requested. A backslash ends the authority for a browser but not for the check, so a value like `https://other.example\@quiltt.app` passed the allowlist while resolving to `other.example` — enough to redirect the Connector's session token. It now refuses a backslash, and other characters the parser reinterprets or drops, plus hosts a parser would reject outright.
  - **Added** — `QUILTT_API_BASE_URL`, `QUILTT_AUTH_BASE_URL`, `QUILTT_CDN_BASE_URL` and `QUILTT_WEBSOCKETS_BASE_URL` set a service's origin, scheme included. The SDK still appends the paths it owns. Anything unset keeps its production host, as before.
  - **Added** — `apiBase`, `authBase`, `cdnBase` and `websocketsBase` are exported, along with `isTrustedQuilttUrl`.
  - **Added** — origins are allowlisted: Quiltt hosts (`quiltt.io`, `quiltt.dev`, `quiltt.app`, any subdomain) over TLS on the default port, loopback over a plain connection, and any domain listed in `QUILTT_LOCAL_HOST_DOMAINS`. An untrusted origin throws at import instead of falling back to production.
  - **Replaced** — `QUILTT_API_DOMAIN`, `QUILTT_API_INSECURE` and `QUILTT_INTERNAL_HOST_SEPARATOR`. Set the new variables in the same release; local development also needs `QUILTT_LOCAL_HOST_DOMAINS`.

- Updated dependencies []:
  - @quiltt/react@6.1.4
  - @quiltt/vue@6.1.4

## 6.1.3

### Patch Changes

- Updated dependencies []:
  - @quiltt/react@6.1.3
  - @quiltt/vue@6.1.3

## 6.1.2

### Patch Changes

- Updated dependencies [[`295fa70`](https://github.com/quiltt/quiltt-sdks/commit/295fa702a7c01685c81f7cf5b9e0d59584d6ccec)]:
  - @quiltt/react@6.1.2
  - @quiltt/vue@6.1.2

## 6.1.1

### Patch Changes

- Updated dependencies [[`a3cabf9`](https://github.com/quiltt/quiltt-sdks/commit/a3cabf9d2efa6121fe6959a569a9f651db9340e4)]:
  - @quiltt/react@6.1.1
  - @quiltt/vue@6.1.1

## 6.1.0

### Minor Changes

- [#508](https://github.com/quiltt/quiltt-sdks/pull/508) [`9e01caa`](https://github.com/quiltt/quiltt-sdks/commit/9e01caacabc3288b48f0a40fb4473c0e1998158f) Thanks [@zubairaziz](https://github.com/zubairaziz)! - Add Capacitor Vue QuilttConnector bridge component with tests and examples

  - **Capacitor**: Add `components/vue/QuilttConnector.ts` — a Vue 3 `defineComponent` bridge that embeds the Quiltt Connector in an iframe and handles OAuth flows via Capacitor native plugins (mirrors the existing React `QuilttConnector` component)
  - **Capacitor**: Update `vue.ts` to export the new `QuilttConnector` component from `@quiltt/capacitor/vue`
  - **Capacitor**: Add `vue-QuilttConnector.test.ts` with 7 tests covering iframe rendering, URL building, theme mode, OAuth callback exposure, deep link lifecycle, and error states
  - **Capacitor**: Add `components/vue/index.ts` entry point and update module-loads test coverage
  - **Examples**: Update `capacitor-vue` example app to use `QuilttConnector` bridge component (replaces `QuilttContainer` for the inline panel), matching the React example pattern
  - **Examples**: Update capacitor-vue e2e tests (`home.spec.ts`, `connector-flow.spec.ts`) to target the new iframe-based component

### Patch Changes

- Updated dependencies [[`9e01caa`](https://github.com/quiltt/quiltt-sdks/commit/9e01caacabc3288b48f0a40fb4473c0e1998158f)]:
  - @quiltt/vue@6.1.0
  - @quiltt/react@6.1.0

## 6.0.2

### Patch Changes

- Updated dependencies []:
  - @quiltt/react@6.0.2
  - @quiltt/vue@6.0.2

## 6.0.1

### Patch Changes

- Updated dependencies [[`5c60f90`](https://github.com/quiltt/quiltt-sdks/commit/5c60f90a00e7d2a9eb7a7a5a9139a47d78677101)]:
  - @quiltt/react@6.0.1
  - @quiltt/vue@6.0.1

## 6.0.0

### Major Changes

- [#475](https://github.com/quiltt/quiltt-sdks/pull/475) [`bfc1035`](https://github.com/quiltt/quiltt-sdks/commit/bfc10352aae42264e9b40e2af856cf3e6979cd45) Thanks [@mateusz-pietras](https://github.com/mateusz-pietras)! - **Breaking:** `@quiltt/react` and `@quiltt/vue` dropped the deprecated `oauthRedirectUrl` prop, so the components re-exported from `@quiltt/capacitor/react` and `@quiltt/capacitor/vue` no longer accept it — pass `appLauncherUrl` instead. `@quiltt/capacitor/vue` also stops re-exporting `QuilttConnector` and `QuilttConnectorHandle` from `@quiltt/vue`; render the Connector inline with `QuilttContainer`.

### Patch Changes

- Updated dependencies []:
  - @quiltt/react@6.0.0
  - @quiltt/vue@6.0.0

## 5.3.0

### Minor Changes

- [#470](https://github.com/quiltt/quiltt-sdks/pull/470) [`0669bd0`](https://github.com/quiltt/quiltt-sdks/commit/0669bd08048010791008f62b5368ee3a5beeb7d0) Thanks [@zubairaziz](https://github.com/zubairaziz)! - Expose `themeMode` prop on all Connector SDK components

  Add a new `themeMode` prop (`'light' | 'dark' | 'auto'`) to control the Connector UI color scheme across all SDKs. Passed as `quiltt-theme-mode` HTML attribute (web) or `theme_mode` URL parameter (mobile). Resolves with priority: SDK override → Dashboard default → `'light'`.

### Patch Changes

- Updated dependencies [[`0669bd0`](https://github.com/quiltt/quiltt-sdks/commit/0669bd08048010791008f62b5368ee3a5beeb7d0), [`292fc83`](https://github.com/quiltt/quiltt-sdks/commit/292fc8313e2c1dcb58156d5d44ca135857b1f40c)]:
  - @quiltt/react@5.3.0
  - @quiltt/vue@5.3.0

## 5.2.5

### Patch Changes

- Updated dependencies [[`30d2745`](https://github.com/quiltt/quiltt-sdks/commit/30d2745186a38356ec6ecdce32dc70577c4262a3)]:
  - @quiltt/react@5.2.5
  - @quiltt/vue@5.2.5

## 5.2.4

### Patch Changes

- [#451](https://github.com/quiltt/quiltt-sdks/pull/451) [`e8179ce`](https://github.com/quiltt/quiltt-sdks/commit/e8179ce5dd340b0804da1836c97aec62604d91f2) Thanks [@zubairaziz](https://github.com/zubairaziz)! - Internal: re-run the release. No changes to the public API.

- Updated dependencies [[`e8179ce`](https://github.com/quiltt/quiltt-sdks/commit/e8179ce5dd340b0804da1836c97aec62604d91f2)]:
  - @quiltt/vue@5.2.4
  - @quiltt/react@5.2.4

## 5.2.3

### Patch Changes

- Updated dependencies [[`f5968c6`](https://github.com/quiltt/quiltt-sdks/commit/f5968c65bd5de1bf421d96bc371473f1e9ba4763)]:
  - @quiltt/react@5.2.3
  - @quiltt/vue@5.2.3

## 5.2.2

### Patch Changes

- [#433](https://github.com/quiltt/quiltt-sdks/pull/433) [`fe56694`](https://github.com/quiltt/quiltt-sdks/commit/fe56694ea4c6da913760a3f1f14403fd11e7c484) Thanks [@zubairaziz](https://github.com/zubairaziz)! - Rename the plugin method `getLaunchUrl` to `getAppLauncherUrl`, matching `appLauncherUrl` elsewhere in the SDK. A caller of `getLaunchUrl`, native or JavaScript, must switch to the new name.

- [#444](https://github.com/quiltt/quiltt-sdks/pull/444) [`ac582f5`](https://github.com/quiltt/quiltt-sdks/commit/ac582f5313c206765b17ebaacd6d50327130a552) Thanks [@zubairaziz](https://github.com/zubairaziz)! - Internal: re-run the release. No changes to the public API.

- Updated dependencies [[`ac582f5`](https://github.com/quiltt/quiltt-sdks/commit/ac582f5313c206765b17ebaacd6d50327130a552)]:
  - @quiltt/react@5.2.2
  - @quiltt/vue@5.2.2

## 5.2.1

### Patch Changes

- [#436](https://github.com/quiltt/quiltt-sdks/pull/436) [`4062b87`](https://github.com/quiltt/quiltt-sdks/commit/4062b87e6868b253bd2e878a2d64c754ed9dbf41) Thanks [@zubairaziz](https://github.com/zubairaziz)! - Added integration tests across all SDK packages (React, Vue, Capacitor React/Vue, React Native, Android, Flutter, and iOS) and validated consistent connector behavior

- Updated dependencies [[`4062b87`](https://github.com/quiltt/quiltt-sdks/commit/4062b87e6868b253bd2e878a2d64c754ed9dbf41)]:
  - @quiltt/react@5.2.1
  - @quiltt/vue@5.2.1

## 5.2.0

### Minor Changes

- [#427](https://github.com/quiltt/quiltt-sdks/pull/427) [`6d4b768`](https://github.com/quiltt/quiltt-sdks/commit/6d4b7683f49d0a6e649a4bdfaff0398669102a63) Thanks [@zubairaziz](https://github.com/zubairaziz)! - Realign every package on one SemVer version. No changes to the public API.

### Patch Changes

- Updated dependencies [[`6d4b768`](https://github.com/quiltt/quiltt-sdks/commit/6d4b7683f49d0a6e649a4bdfaff0398669102a63)]:
  - @quiltt/react@5.2.0
  - @quiltt/vue@5.2.0

## 5.1.3

### Patch Changes

- [#425](https://github.com/quiltt/quiltt-sdks/pull/425) [`c684b3b`](https://github.com/quiltt/quiltt-sdks/commit/c684b3b5f6ea2829e2abfa2a75c0d430edad66a5) Thanks [@zubairaziz](https://github.com/zubairaziz)! - Add @quiltt/capacitor package for Ionic and Capacitor apps

  - Framework-agnostic by default — works with Vue, Angular, Svelte, or vanilla JS
  - Vue 3 components via `@quiltt/capacitor/vue` subpath
  - React components via `@quiltt/capacitor/react` subpath
  - Native iOS (Swift) and Android (Kotlin) plugins for OAuth deep linking
  - Supports Capacitor 6, 7, and 8

  Add @quiltt/vue package for Vue 3 applications

  - `QuilttPlugin` for session management via Vue's provide/inject
  - `useQuilttSession` composable for authentication
  - `useQuilttConnector` composable for programmatic control
  - `QuilttButton`, `QuilttConnector`, `QuilttContainer` components
  - Add `@quiltt/capacitor/vue` entry point for Capacitor apps

  Rename `oauthRedirectUrl` to `appLauncherUrl` for mobile OAuth flows

  This change introduces `appLauncherUrl` as the new preferred property name for specifying the Universal Link (iOS) or App Link (Android) that redirects users back to your app after OAuth authentication.

  **Deprecation Warning:** The `oauthRedirectUrl` property is now deprecated but remains fully functional for backwards compatibility. Existing code using `oauthRedirectUrl` will continue to work without modifications.

  **Migration:**

  - Replace `oauthRedirectUrl` with `appLauncherUrl` in your component props
  - The behavior remains identical; only the property name has changed

  **Example:**

  ```tsx
  // Before (deprecated, still works)
  <QuilttConnector oauthRedirectUrl="https://myapp.com/callback" />

  // After (recommended)
  <QuilttConnector appLauncherUrl="https://myapp.com/callback" />
  ```

- Updated dependencies [[`c684b3b`](https://github.com/quiltt/quiltt-sdks/commit/c684b3b5f6ea2829e2abfa2a75c0d430edad66a5)]:
  - @quiltt/react@5.1.3
  - @quiltt/vue@5.1.3
