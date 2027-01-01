# @quiltt/react-native

## 6.4.2

### Patch Changes

- Updated dependencies [[`d7fdcd9`](https://github.com/quiltt/quiltt-sdks/commit/d7fdcd9560e2abad332d79bb3f2531e55692f69a), [`7995b31`](https://github.com/quiltt/quiltt-sdks/commit/7995b312217d3ab9b37ae2617f8157cba3c293f7)]:
  - @quiltt/core@6.4.2
  - @quiltt/react@6.4.2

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

## 6.4.0

### Minor Changes

- [#648](https://github.com/quiltt/quiltt-sdks/pull/648) [`c293435`](https://github.com/quiltt/quiltt-sdks/commit/c293435f44987827022dcf1c77934ec60741ddf8) Thanks [@zubairaziz](https://github.com/zubairaziz)! - The React Native `QuilttConnector` waits for the Session token passed to `QuilttProvider` to validate before it loads, so it never starts with a previous session.

  - A token that is rejected or cannot be verified shows "Unable to verify your session." and reports `session_unavailable`, a new `ExitError` code. The `ExitError` event fires right away; `onExit` and `onExitError` fire when the end-user presses Exit, as they do for other startup failures.
  - When the token changes while the Connector is open, the Connector signs out of the earlier session until the new token validates.
  - A session the app sets after that token validates, such as with `importSession` or `authenticateSession`, is handed to the Connector instead of leaving it on the loading screen.
  - A session the app sets while that token is still being checked replaces it without reporting `session_unavailable`, and the provider token is checked again if the replacement session ends.
  - A token check that another token supersedes while it is in flight no longer writes its session, so the previous account's session cannot take over while the new token validates.

### Patch Changes

- [#653](https://github.com/quiltt/quiltt-sdks/pull/653) [`d58a36a`](https://github.com/quiltt/quiltt-sdks/commit/d58a36a747b2aa2c209d948a012dc9fc60f11489) Thanks [@zubairaziz](https://github.com/zubairaziz)! - Surface why the Connector could not open an institution in `onExitError` metadata on mobile. `metadata.error` now carries `{ code, message }` from the Connector's `errorCode` (`feature_not_enabled`, `institution_unresolvable`), keeps codes it does not know, defers to a startup `reason` when both are present, and maps startup reasons to timeout and load-failure messages. `ConnectorSDKCallbackError.code` in `@quiltt/core` now accepts these codes and any other string, and `getConnectorSDKErrorMessage` maps an error code to its message.

- Updated dependencies [[`d58a36a`](https://github.com/quiltt/quiltt-sdks/commit/d58a36a747b2aa2c209d948a012dc9fc60f11489), [`5fece66`](https://github.com/quiltt/quiltt-sdks/commit/5fece66e9052730e4051da16512c6b94c5daa461), [`c293435`](https://github.com/quiltt/quiltt-sdks/commit/c293435f44987827022dcf1c77934ec60741ddf8)]:
  - @quiltt/core@6.4.0
  - @quiltt/react@6.4.0

## 6.3.3

### Patch Changes

- [#636](https://github.com/quiltt/quiltt-sdks/pull/636) [`8828880`](https://github.com/quiltt/quiltt-sdks/commit/8828880c01264dbbd33aa575277eb41a4afbf9c7) Thanks [@zubairaziz](https://github.com/zubairaziz)! - Keep the React Native `QuilttConnector` in step with the session after the Connector loads. A token that arrives or changes later now reaches the Connector, ending the session signs the Connector out, and a new `connectionId` or `institution` applies without reloading it. Values with quotes no longer break the options script

- [#626](https://github.com/quiltt/quiltt-sdks/pull/626) [`4973841`](https://github.com/quiltt/quiltt-sdks/commit/4973841e3f6389d3a298fb4a7367c281d8bf385c) Thanks [@zubairaziz](https://github.com/zubairaziz)! - Install `base-64` and `react-native-url-polyfill` automatically instead of requiring them as peer dependencies, and stop pinning `react-native-safe-area-context` as a direct dependency. Apps now only add the packages that contain native code — `react-native-webview` and `react-native-safe-area-context` — so `SafeAreaProvider` resolves to the app's single copy of `react-native-safe-area-context`.

- [#651](https://github.com/quiltt/quiltt-sdks/pull/651) [`01a6f2f`](https://github.com/quiltt/quiltt-sdks/commit/01a6f2facfe5df542f57e486602131d92d228db8) Thanks [@zubairaziz](https://github.com/zubairaziz)! - Fix the React Native `QuilttConnector` ignoring every Connector event on iOS. Exiting the Connector reaches `onExit` and `onExitAbort` again, a finished connection reaches `onExitSuccess`, and a loaded Connector no longer shows "The Connector did not finish loading" after the startup timeout.

- [#627](https://github.com/quiltt/quiltt-sdks/pull/627) [`bb3e086`](https://github.com/quiltt/quiltt-sdks/commit/bb3e086f5bcd0fa09bc90ef340285e5b43b96208) Thanks [@zubairaziz](https://github.com/zubairaziz)! - Export `MIN_INSTITUTION_SEARCH_TERM_LENGTH` from `@quiltt/core` as the single source of truth for the institutions search minimum, so the API clients, the React and Vue `useQuilttInstitutions` hooks, and the Connector share one value.

  Fix `useQuilttInstitutions` to start searching at that three-character minimum. Two-character terms previously issued a search request, so the API's rejection surfaced through `onError` while the user was still typing. Rejecting a shorter term also resets the stored search term, so retyping the previous term starts a new search instead of leaving `isSearching` stuck.

- [#626](https://github.com/quiltt/quiltt-sdks/pull/626) [`4973841`](https://github.com/quiltt/quiltt-sdks/commit/4973841e3f6389d3a298fb4a7367c281d8bf385c) Thanks [@zubairaziz](https://github.com/zubairaziz)! - Tidy the declared dependencies across the JS SDKs. `@quiltt/core` drops the unused `braces` dependency and `@types/react` devDependency, and `@quiltt/vue` drops the unused `@vueuse/core` dependency and `@wry/equality` peer. `@quiltt/react` drops its unused `react-dom` peer and declares Apollo's required `graphql` and `rxjs` peers to match `@quiltt/vue`, and `@quiltt/capacitor` drops its unused optional `react-dom` peer. In `@quiltt/react-native`, error reporting now loads Honeybadger lazily and only when `HONEYBADGER_API_KEY_REACT_NATIVE` is configured, so apps that do not report errors no longer initialize it.

- Updated dependencies [[`fc3d816`](https://github.com/quiltt/quiltt-sdks/commit/fc3d8165c8a9b51ea7bb54b61b6d721485d42d4c), [`4973841`](https://github.com/quiltt/quiltt-sdks/commit/4973841e3f6389d3a298fb4a7367c281d8bf385c), [`399d4fc`](https://github.com/quiltt/quiltt-sdks/commit/399d4fc2bee75c7508b687c6d84e19c037a2cab0), [`bb3e086`](https://github.com/quiltt/quiltt-sdks/commit/bb3e086f5bcd0fa09bc90ef340285e5b43b96208), [`4973841`](https://github.com/quiltt/quiltt-sdks/commit/4973841e3f6389d3a298fb4a7367c281d8bf385c)]:
  - @quiltt/react@6.3.3
  - @quiltt/core@6.3.3

## 6.3.2

### Patch Changes

- [#617](https://github.com/quiltt/quiltt-sdks/pull/617) [`2240321`](https://github.com/quiltt/quiltt-sdks/commit/2240321e7a5be710d6557a02da6cc6b22af1c491) Thanks [@zubairaziz](https://github.com/zubairaziz)! - Deprecate the `onOpen` prop on the `@quiltt/react-native` and `@quiltt/capacitor` Connector components. Neither component ever invoked it; it is still accepted so existing code keeps compiling, and will be removed in the next major release. Use `onLoad` instead.

  Deprecate `handleOAuthCallback` on both Connector handles: OAuth completes without it as long as the hosting screen stays mounted, and the method is retained only for compatibility.

- [#617](https://github.com/quiltt/quiltt-sdks/pull/617) [`2240321`](https://github.com/quiltt/quiltt-sdks/commit/2240321e7a5be710d6557a02da6cc6b22af1c491) Thanks [@zubairaziz](https://github.com/zubairaziz)! - Align Connector documentation with SDK behaviour. The `themeMode` JSDoc now states that an unset value falls back to the Dashboard default and then `light`, rather than claiming `light` is the default.

  Correct the OAuth app-link guidance in the React Native, Vue, and Capacitor READMEs: the returning app link needs no forwarding, and the Connector must stay mounted while it opens. Fix the Flutter README examples, which called an undefined `_setConnectionId`, and list the callbacks each mobile SDK actually supports.

- Updated dependencies [[`2240321`](https://github.com/quiltt/quiltt-sdks/commit/2240321e7a5be710d6557a02da6cc6b22af1c491)]:
  - @quiltt/core@6.3.2
  - @quiltt/react@6.3.2

## 6.3.1

### Patch Changes

- Updated dependencies [[`f4ebf97`](https://github.com/quiltt/quiltt-sdks/commit/f4ebf97e3be22c5f8759afb838cf185a1db999d9)]:
  - @quiltt/core@6.3.1
  - @quiltt/react@6.3.1

## 6.3.0

### Minor Changes

- [#604](https://github.com/quiltt/quiltt-sdks/pull/604) [`8a5f6d6`](https://github.com/quiltt/quiltt-sdks/commit/8a5f6d6a86dab35bdd059a81473ce75a7fc87467) Thanks [@zubairaziz](https://github.com/zubairaziz)! - Surface Connector startup failures instead of leaving the user on a blank WebView.

  `QuilttConnector` now checks the Connector document and the JavaScript assets it declares before mounting, watches the WebView until the `Load` handshake completes, and gives up after `startupTimeoutMs` (20s by default) instead of waiting forever. A startup that fails shows what went wrong and offers "Try again" for a failed asset, or "Exit" otherwise — so an invalid `connectorId` no longer sits on a loading state. `ExitError` reports the reason in `metadata.error` (`code`, `message`, `statusCode`, `url`), and `@quiltt/core` exports `ConnectorSDKCallbackError` and `ConnectorSDKStartupErrorCode` so an app can branch on `preflight_failed`, `asset_load_failed`, `webview_failed`, and `startup_timeout`. A timeout keeps the WebView mounted, so a slow start that completes late still opens the Connector.

### Patch Changes

- Updated dependencies [[`8a5f6d6`](https://github.com/quiltt/quiltt-sdks/commit/8a5f6d6a86dab35bdd059a81473ce75a7fc87467)]:
  - @quiltt/core@6.3.0
  - @quiltt/react@6.3.0

## 6.2.0

### Minor Changes

- [#590](https://github.com/quiltt/quiltt-sdks/pull/590) [`4d54ff7`](https://github.com/quiltt/quiltt-sdks/commit/4d54ff78df69cb7eb6e83edd7500ab1669d085b3) Thanks [@sirwolfgang](https://github.com/sirwolfgang)! - Signing out now sticks, and a late answer — a sign-out, a rejected token, an expiry — can no longer end a session that replaced it. The fixes live in `@quiltt/react` and `@quiltt/core` and reach React Native through its re-exports, so upgrading this package is enough to get them.

  - **Added** — the session helpers and types (`createSessionController`, `SESSION_STORAGE_KEY`, `sharedSessionTokenSource`, `SessionController`, `SessionTokenSource`) are exported from `@quiltt/react-native` as well, so an app can import them without depending on `@quiltt/core` directly.
  - **Fixed** — `QuilttAuthProvider` no longer documents a loading state it does not have: a `token` passed in is adopted in an effect, so children render immediately and the session arrives a render later.

### Patch Changes

- Updated dependencies [[`4d54ff7`](https://github.com/quiltt/quiltt-sdks/commit/4d54ff78df69cb7eb6e83edd7500ab1669d085b3)]:
  - @quiltt/core@6.2.0
  - @quiltt/react@6.2.0

## 6.1.6

### Patch Changes

- Updated dependencies [[`b9a7a9d`](https://github.com/quiltt/quiltt-sdks/commit/b9a7a9d1f5a16d7530f0389c7c3cad083c2f0167)]:
  - @quiltt/core@6.1.6
  - @quiltt/react@6.1.6

## 6.1.5

### Patch Changes

- Updated dependencies [[`eac5d2a`](https://github.com/quiltt/quiltt-sdks/commit/eac5d2a5b0ac26728b40131e8b755e623fbb5fc3), [`eac5d2a`](https://github.com/quiltt/quiltt-sdks/commit/eac5d2a5b0ac26728b40131e8b755e623fbb5fc3), [`eac5d2a`](https://github.com/quiltt/quiltt-sdks/commit/eac5d2a5b0ac26728b40131e8b755e623fbb5fc3)]:
  - @quiltt/core@6.1.5
  - @quiltt/react@6.1.5

## 6.1.4

### Patch Changes

- [#560](https://github.com/quiltt/quiltt-sdks/pull/560) [`e7732ff`](https://github.com/quiltt/quiltt-sdks/commit/e7732ff15ffef69dd3c81dd5e1167f9e151ddb5b) Thanks [@sirwolfgang](https://github.com/sirwolfgang)! - Configure each service origin explicitly, and refuse a base URL outside Quiltt.

  - **Fixed** — the Connector host is built from `connectorId`, so an ID containing a `/` or `?` could point the iframe or WebView, and the session token in its URL, at another host. `@quiltt/capacitor` and `@quiltt/react-native` now refuse an ID that does not resolve to a Quiltt host, and report an error instead of loading.
  - **Fixed** — `isTrustedQuilttUrl` read some URLs differently than a browser does, so a host it accepted was not always the host that got requested. A backslash ends the authority for a browser but not for the check, so a value like `https://other.example\@quiltt.app` passed the allowlist while resolving to `other.example` — enough to redirect the Connector's session token. It now refuses a backslash, and other characters the parser reinterprets or drops, plus hosts a parser would reject outright.
  - **Added** — `QUILTT_API_BASE_URL`, `QUILTT_AUTH_BASE_URL`, `QUILTT_CDN_BASE_URL` and `QUILTT_WEBSOCKETS_BASE_URL` set a service's origin, scheme included. The SDK still appends the paths it owns. Anything unset keeps its production host, as before.
  - **Added** — `apiBase`, `authBase`, `cdnBase` and `websocketsBase` are exported, along with `isTrustedQuilttUrl`.
  - **Added** — origins are allowlisted: Quiltt hosts (`quiltt.io`, `quiltt.dev`, `quiltt.app`, any subdomain) over TLS on the default port, loopback over a plain connection, and any domain listed in `QUILTT_LOCAL_HOST_DOMAINS`. An untrusted origin throws at import instead of falling back to production.
  - **Replaced** — `QUILTT_API_DOMAIN`, `QUILTT_API_INSECURE` and `QUILTT_INTERNAL_HOST_SEPARATOR`. Set the new variables in the same release; local development also needs `QUILTT_LOCAL_HOST_DOMAINS`.

- Updated dependencies [[`e7732ff`](https://github.com/quiltt/quiltt-sdks/commit/e7732ff15ffef69dd3c81dd5e1167f9e151ddb5b)]:
  - @quiltt/core@6.1.4
  - @quiltt/react@6.1.4

## 6.1.3

### Patch Changes

- Updated dependencies [[`b09ad7c`](https://github.com/quiltt/quiltt-sdks/commit/b09ad7c03a6e15e145a816ebe545acafff38e11e)]:
  - @quiltt/core@6.1.3
  - @quiltt/react@6.1.3

## 6.1.2

### Patch Changes

- [#552](https://github.com/quiltt/quiltt-sdks/pull/552) [`54a7d8b`](https://github.com/quiltt/quiltt-sdks/commit/54a7d8b717a15e76f4c641ef87d8d5ecbda9e45e) Thanks [@zubairaziz](https://github.com/zubairaziz)! - Fix OAuth handoff aborting on some Android 11+ devices when the URL-open preflight misreports. The mobile SDKs no longer treat `canOpenURL`/`canLaunchUrl`/`resolveActivity` as authoritative — they attempt to open the OAuth URL directly and fire `onExitError` only when the open itself fails, so bank redirects succeed on devices where package-visibility filtering would otherwise abort the flow.

  Fix `@quiltt/react-native` retrying the fallback URL with the raw double-encoded value, which could never open. The fallback now runs only when normalization changed the URL and the original is a well-formed HTTPS URL.

- Updated dependencies [[`295fa70`](https://github.com/quiltt/quiltt-sdks/commit/295fa702a7c01685c81f7cf5b9e0d59584d6ccec)]:
  - @quiltt/react@6.1.2
  - @quiltt/core@6.1.2

## 6.1.1

### Patch Changes

- Updated dependencies [[`a3cabf9`](https://github.com/quiltt/quiltt-sdks/commit/a3cabf9d2efa6121fe6959a569a9f651db9340e4)]:
  - @quiltt/core@6.1.1
  - @quiltt/react@6.1.1

## 6.1.0

### Patch Changes

- Updated dependencies []:
  - @quiltt/core@6.1.0
  - @quiltt/react@6.1.0

## 6.0.2

### Patch Changes

- Updated dependencies [[`462c095`](https://github.com/quiltt/quiltt-sdks/commit/462c095c4781fcc0e3dbe8bd124a70670b9444f5)]:
  - @quiltt/core@6.0.2
  - @quiltt/react@6.0.2

## 6.0.1

### Patch Changes

- [#487](https://github.com/quiltt/quiltt-sdks/pull/487) [`6bb6f33`](https://github.com/quiltt/quiltt-sdks/commit/6bb6f3370347f0885a51fb6df4379d90ee850a09) Thanks [@zubairaziz](https://github.com/zubairaziz)! - Fix unhandled OAuth URL rejections across all mobile SDKs

  - **react-native**: `handleOAuthUrl` is now `async`, await's `Linking.openURL()`,
    calls `Linking.canOpenURL()` as a preflight, and propagates failures through
    `onExitError` so host apps can surface error recovery UI.
  - **iOS**: Added `UIApplication.shared.canOpenURL()` preflight and fires
    `onExitError` when the URL cannot be opened.
  - **Android**: Added `Intent.resolveActivity()` preflight before `startActivity`
    and fires `onExitError` on failure.
  - **Flutter**: Added `canLaunchUrlString()` preflight before `launchUrlString`,
    checks the launch result, and fires `onExitError` on failure.

  Previously, failed OAuth URL opens (e.g. Plaid OAuth URLs the OS cannot handle)
  surfaced as unhandled promise rejections or silent failures without notifying
  the host app. The connector would appear to freeze after the user tapped
  "Connect." Host apps can now listen to `onExitError` to show a recovery UI.

- [#483](https://github.com/quiltt/quiltt-sdks/pull/483) [`5c60f90`](https://github.com/quiltt/quiltt-sdks/commit/5c60f90a00e7d2a9eb7a7a5a9139a47d78677101) Thanks [@jethfo](https://github.com/jethfo)! - Fix dark mode background flashes in the React Native Connector

  When using `themeMode="dark"`, the native wrapper around the Quiltt Connector WebView now uses transparent backgrounds instead of hardcoded light ones. This eliminates white flashes and white safe-area insets during loading.

  - **Android**: SafeAreaView wrapper background set to `transparent` to prevent white bleed in the status bar area
  - **iOS**: WebView background set to `transparent` and native loading spinner disabled (`startInLoadingState: false`), since Quiltt renders its own branded loader inside the WebView HTML

- Updated dependencies [[`5c60f90`](https://github.com/quiltt/quiltt-sdks/commit/5c60f90a00e7d2a9eb7a7a5a9139a47d78677101)]:
  - @quiltt/core@6.0.1
  - @quiltt/react@6.0.1

## 6.0.0

### Major Changes

- [#475](https://github.com/quiltt/quiltt-sdks/pull/475) [`bfc1035`](https://github.com/quiltt/quiltt-sdks/commit/bfc10352aae42264e9b40e2af856cf3e6979cd45) Thanks [@mateusz-pietras](https://github.com/mateusz-pietras)! - **Breaking:** Remove the deprecated `oauthRedirectUrl` prop from `QuilttConnector`. Pass `appLauncherUrl` instead; an OAuth redirect that has no `appLauncherUrl` now reports that it needs one rather than falling back to `oauthRedirectUrl`.

### Patch Changes

- Updated dependencies []:
  - @quiltt/core@6.0.0
  - @quiltt/react@6.0.0

## 5.3.0

### Minor Changes

- [#470](https://github.com/quiltt/quiltt-sdks/pull/470) [`0669bd0`](https://github.com/quiltt/quiltt-sdks/commit/0669bd08048010791008f62b5368ee3a5beeb7d0) Thanks [@zubairaziz](https://github.com/zubairaziz)! - Expose `themeMode` prop on all Connector SDK components

  Add a new `themeMode` prop (`'light' | 'dark' | 'auto'`) to control the Connector UI color scheme across all SDKs. Passed as `quiltt-theme-mode` HTML attribute (web) or `theme_mode` URL parameter (mobile). Resolves with priority: SDK override → Dashboard default → `'light'`.

### Patch Changes

- Updated dependencies [[`0669bd0`](https://github.com/quiltt/quiltt-sdks/commit/0669bd08048010791008f62b5368ee3a5beeb7d0), [`292fc83`](https://github.com/quiltt/quiltt-sdks/commit/292fc8313e2c1dcb58156d5d44ca135857b1f40c)]:
  - @quiltt/react@5.3.0
  - @quiltt/core@5.3.0

## 5.2.5

### Patch Changes

- Updated dependencies [[`30d2745`](https://github.com/quiltt/quiltt-sdks/commit/30d2745186a38356ec6ecdce32dc70577c4262a3)]:
  - @quiltt/core@5.2.5
  - @quiltt/react@5.2.5

## 5.2.4

### Patch Changes

- Updated dependencies [[`e8179ce`](https://github.com/quiltt/quiltt-sdks/commit/e8179ce5dd340b0804da1836c97aec62604d91f2)]:
  - @quiltt/core@5.2.4
  - @quiltt/react@5.2.4

## 5.2.3

### Patch Changes

- Updated dependencies [[`f5968c6`](https://github.com/quiltt/quiltt-sdks/commit/f5968c65bd5de1bf421d96bc371473f1e9ba4763)]:
  - @quiltt/react@5.2.3
  - @quiltt/core@5.2.3

## 5.2.2

### Patch Changes

- [#444](https://github.com/quiltt/quiltt-sdks/pull/444) [`ac582f5`](https://github.com/quiltt/quiltt-sdks/commit/ac582f5313c206765b17ebaacd6d50327130a552) Thanks [@zubairaziz](https://github.com/zubairaziz)! - Internal: re-run the release. No changes to the public API.

- Updated dependencies [[`ac582f5`](https://github.com/quiltt/quiltt-sdks/commit/ac582f5313c206765b17ebaacd6d50327130a552)]:
  - @quiltt/react@5.2.2
  - @quiltt/core@5.2.2

## 5.2.1

### Patch Changes

- [#436](https://github.com/quiltt/quiltt-sdks/pull/436) [`4062b87`](https://github.com/quiltt/quiltt-sdks/commit/4062b87e6868b253bd2e878a2d64c754ed9dbf41) Thanks [@zubairaziz](https://github.com/zubairaziz)! - Added integration tests across all SDK packages (React, Vue, Capacitor React/Vue, React Native, Android, Flutter, and iOS) and validated consistent connector behavior

- Updated dependencies [[`4062b87`](https://github.com/quiltt/quiltt-sdks/commit/4062b87e6868b253bd2e878a2d64c754ed9dbf41)]:
  - @quiltt/react@5.2.1
  - @quiltt/core@5.2.1

## 5.2.0

### Minor Changes

- [#427](https://github.com/quiltt/quiltt-sdks/pull/427) [`6d4b768`](https://github.com/quiltt/quiltt-sdks/commit/6d4b7683f49d0a6e649a4bdfaff0398669102a63) Thanks [@zubairaziz](https://github.com/zubairaziz)! - Realign every package on one SemVer version. No changes to the public API.

### Patch Changes

- Updated dependencies [[`6d4b768`](https://github.com/quiltt/quiltt-sdks/commit/6d4b7683f49d0a6e649a4bdfaff0398669102a63)]:
  - @quiltt/react@5.2.0
  - @quiltt/core@5.2.0

## 5.1.3

### Patch Changes

- [#425](https://github.com/quiltt/quiltt-sdks/pull/425) [`c684b3b`](https://github.com/quiltt/quiltt-sdks/commit/c684b3b5f6ea2829e2abfa2a75c0d430edad66a5) Thanks [@zubairaziz](https://github.com/zubairaziz)! - Rename `oauthRedirectUrl` to `appLauncherUrl` for mobile OAuth flows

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
  - @quiltt/core@5.1.3
  - @quiltt/react@5.1.3

## 5.1.2

### Patch Changes

- Updated dependencies [[`aca4d51`](https://github.com/quiltt/quiltt-sdks/commit/aca4d51bc699f80e50977d28b120280db9a4414d)]:
  - @quiltt/core@5.1.2
  - @quiltt/react@5.1.2

## 5.1.1

### Patch Changes

- [#419](https://github.com/quiltt/quiltt-sdks/pull/419) [`5f5846a`](https://github.com/quiltt/quiltt-sdks/commit/5f5846a1d807f517c156bbebe60d639256a7db1e) Thanks [@rubendinho](https://github.com/rubendinho)! - Update telemetry headers

- Updated dependencies [[`5f5846a`](https://github.com/quiltt/quiltt-sdks/commit/5f5846a1d807f517c156bbebe60d639256a7db1e), [`0756cb5`](https://github.com/quiltt/quiltt-sdks/commit/0756cb59d3fb55208cc2d1bdc10a2a8d5b66b595)]:
  - @quiltt/react@5.1.1
  - @quiltt/core@5.1.1

## 5.1.0

### Patch Changes

- Updated dependencies [[`2d918a0`](https://github.com/quiltt/quiltt-sdks/commit/2d918a089f8546bb7d20db1eefd958beca296ee0), [`177a4fc`](https://github.com/quiltt/quiltt-sdks/commit/177a4fc3d70fa3f313f6586396719dae9763cf4b)]:
  - @quiltt/core@5.1.0
  - @quiltt/react@5.1.0

## 5.0.3

### Patch Changes

- [#410](https://github.com/quiltt/quiltt-sdks/pull/410) [`628887c`](https://github.com/quiltt/quiltt-sdks/commit/628887cc592b492a1fb38ff5898aeda969140855) Thanks [@zubairaziz](https://github.com/zubairaziz)! - Re-Export Upstream Packages

- Updated dependencies [[`099070b`](https://github.com/quiltt/quiltt-sdks/commit/099070b984f7375491e1c736bc3fbd35c93c7fd3), [`628887c`](https://github.com/quiltt/quiltt-sdks/commit/628887cc592b492a1fb38ff5898aeda969140855)]:
  - @quiltt/core@5.0.3
  - @quiltt/react@5.0.3

## 5.0.2

### Patch Changes

- Updated dependencies [[`0262754`](https://github.com/quiltt/quiltt-sdks/commit/0262754fa680d39cea1426a09796783488a4f4d6)]:
  - @quiltt/react@5.0.2
  - @quiltt/core@5.0.2

## 5.0.1

### Patch Changes

- [#399](https://github.com/quiltt/quiltt-sdks/pull/399) [`77d11b6`](https://github.com/quiltt/quiltt-sdks/commit/77d11b69ceb950da9ca500aa73bae7a3abdfb3a2) Thanks [@CarltonHowell](https://github.com/CarltonHowell)! - Output commonJS

- [#402](https://github.com/quiltt/quiltt-sdks/pull/402) [`97eccbe`](https://github.com/quiltt/quiltt-sdks/commit/97eccbe6df42843307a11d28a0a8b5a36e43f3d9) Thanks [@zubairaziz](https://github.com/zubairaziz)! - Remove Node.js Dependencies in React Native Builds

- [#404](https://github.com/quiltt/quiltt-sdks/pull/404) [`45eb8c9`](https://github.com/quiltt/quiltt-sdks/commit/45eb8c907f51c0c8c5a3c069c35e0f301a4c374f) Thanks [@zubairaziz](https://github.com/zubairaziz)! - Add Subpath Exports and Reorganize Core Modules

- Updated dependencies [[`b714ff3`](https://github.com/quiltt/quiltt-sdks/commit/b714ff3b3ee878445ca8e09903153ac0b43d693b), [`77d11b6`](https://github.com/quiltt/quiltt-sdks/commit/77d11b69ceb950da9ca500aa73bae7a3abdfb3a2), [`97eccbe`](https://github.com/quiltt/quiltt-sdks/commit/97eccbe6df42843307a11d28a0a8b5a36e43f3d9), [`2bf07c3`](https://github.com/quiltt/quiltt-sdks/commit/2bf07c36bf8dc573f01db8f4c69a48e05d313b8b), [`45eb8c9`](https://github.com/quiltt/quiltt-sdks/commit/45eb8c907f51c0c8c5a3c069c35e0f301a4c374f)]:
  - @quiltt/react@5.0.1
  - @quiltt/core@5.0.1

## 5.0.0

### Major Changes

- [#394](https://github.com/quiltt/quiltt-sdks/pull/394) [`2ba646a`](https://github.com/quiltt/quiltt-sdks/commit/2ba646a2efcb7bef7949dab74778ab1c3babdb84) Thanks [@zubairaziz](https://github.com/zubairaziz)! - Migrate Apollo Client to v4

### Minor Changes

- [#395](https://github.com/quiltt/quiltt-sdks/pull/395) [`f635500`](https://github.com/quiltt/quiltt-sdks/commit/f635500f17ab8a76aa0fb87ed7f4971e63a93f12) Thanks [@zubairaziz](https://github.com/zubairaziz)! - Enhanced SDK telemetry with standardized User-Agent headers

### Patch Changes

- Updated dependencies [[`f635500`](https://github.com/quiltt/quiltt-sdks/commit/f635500f17ab8a76aa0fb87ed7f4971e63a93f12), [`2ba646a`](https://github.com/quiltt/quiltt-sdks/commit/2ba646a2efcb7bef7949dab74778ab1c3babdb84)]:
  - @quiltt/react@5.0.0
  - @quiltt/core@5.0.0

## 4.5.1

### Patch Changes

- [#389](https://github.com/quiltt/quiltt-sdks/pull/389) [`a6a2a7e`](https://github.com/quiltt/quiltt-sdks/commit/a6a2a7ea94c7204a69b53f191ee738bcdc520a10) Thanks [@zubairaziz](https://github.com/zubairaziz)! - Upgrade React versions across all projects

- Updated dependencies [[`a6a2a7e`](https://github.com/quiltt/quiltt-sdks/commit/a6a2a7ea94c7204a69b53f191ee738bcdc520a10)]:
  - @quiltt/react@4.5.1
  - @quiltt/core@4.5.1

## 4.5.0

### Minor Changes

- [#386](https://github.com/quiltt/quiltt-sdks/pull/386) [`0bf706c`](https://github.com/quiltt/quiltt-sdks/commit/0bf706ce2ad926304d6eac739ee58971736f913e) Thanks [@zubairaziz](https://github.com/zubairaziz)! - Update platform webview props

### Patch Changes

- Updated dependencies [[`31cd190`](https://github.com/quiltt/quiltt-sdks/commit/31cd1902618ebc2314d42dd7aca81b3ab94068ea), [`0bf706c`](https://github.com/quiltt/quiltt-sdks/commit/0bf706ce2ad926304d6eac739ee58971736f913e)]:
  - @quiltt/core@4.5.0
  - @quiltt/react@4.5.0

## 4.4.0

### Patch Changes

- Updated dependencies [[`0af4e66`](https://github.com/quiltt/quiltt-sdks/commit/0af4e6622d1542e0c0c02ac7e897e3e4f9219cbd)]:
  - @quiltt/react@4.4.0
  - @quiltt/core@4.4.0

## 4.3.3

### Patch Changes

- Updated dependencies [[`fdc91e3`](https://github.com/quiltt/quiltt-sdks/commit/fdc91e3efb3f63659580f2d1d2ea0ff7fcaee8f5)]:
  - @quiltt/react@4.3.3
  - @quiltt/core@4.3.3

## 4.3.2

### Patch Changes

- Updated dependencies [[`c022ebe`](https://github.com/quiltt/quiltt-sdks/commit/c022ebed0c82404a1bdbf5abbaf6e60b49f2d07a)]:
  - @quiltt/react@4.3.2
  - @quiltt/core@4.3.2

## 4.3.1

### Patch Changes

- Updated dependencies [[`dc376b5`](https://github.com/quiltt/quiltt-sdks/commit/dc376b52dd824d7867ca74677bbfd5c54eff5cdc)]:
  - @quiltt/react@4.3.1
  - @quiltt/core@4.3.1

## 4.3.0

### Minor Changes

- [#363](https://github.com/quiltt/quiltt-sdks/pull/363) [`641d766`](https://github.com/quiltt/quiltt-sdks/commit/641d76620ffbb99bc80fdc9998ac936883fe1d06) Thanks [@zubairaziz](https://github.com/zubairaziz)! - Upgrade rails/actioncable to v8

### Patch Changes

- Updated dependencies [[`641d766`](https://github.com/quiltt/quiltt-sdks/commit/641d76620ffbb99bc80fdc9998ac936883fe1d06)]:
  - @quiltt/react@4.3.0
  - @quiltt/core@4.3.0

## 4.2.3

### Patch Changes

- [#355](https://github.com/quiltt/quiltt-sdks/pull/355) [`6d32f3e`](https://github.com/quiltt/quiltt-sdks/commit/6d32f3e40e7554c512ca63ef532d689d5485e10c) Thanks [@rubendinho](https://github.com/rubendinho)! - Improve error handling in React Native

- Updated dependencies [[`6d32f3e`](https://github.com/quiltt/quiltt-sdks/commit/6d32f3e40e7554c512ca63ef532d689d5485e10c)]:
  - @quiltt/core@4.2.3
  - @quiltt/react@4.2.3

## 4.2.2

### Patch Changes

- Updated dependencies [[`45b3b32`](https://github.com/quiltt/quiltt-sdks/commit/45b3b3270b69b95c9553e149e15870be4f43af3b)]:
  - @quiltt/react@4.2.2
  - @quiltt/core@4.2.2

## 4.2.1

### Patch Changes

- Updated dependencies [[`0233592`](https://github.com/quiltt/quiltt-sdks/commit/02335928bb872a6588c2ca81a1bd9a081053bd29)]:
  - @quiltt/react@4.2.1
  - @quiltt/core@4.2.1

## 4.2.0

### Patch Changes

- Updated dependencies [[`7e27845`](https://github.com/quiltt/quiltt-sdks/commit/7e2784523124c87fc6654d8336f924286daade1b)]:
  - @quiltt/react@4.2.0
  - @quiltt/core@4.2.0

## 4.1.0

### Patch Changes

- Updated dependencies [[`6a387ba`](https://github.com/quiltt/quiltt-sdks/commit/6a387ba0db77912df85c6cd1924f63edf50f9cdd)]:
  - @quiltt/react@4.1.0
  - @quiltt/core@4.1.0

## 4.0.1

### Patch Changes

- Updated dependencies [[`da152b7`](https://github.com/quiltt/quiltt-sdks/commit/da152b7f42606defde5f55488632bcdc095be592)]:
  - @quiltt/react@4.0.1
  - @quiltt/core@4.0.1

## 4.0.0

### Major Changes

- [#333](https://github.com/quiltt/quiltt-sdks/pull/333) [`5afca4a`](https://github.com/quiltt/quiltt-sdks/commit/5afca4a45f357afbb7f6af02088f86230f351e18) Thanks [@zubairaziz](https://github.com/zubairaziz)! - Migrate to 'Navigate' message for URL handling

### Patch Changes

- Updated dependencies [[`5afca4a`](https://github.com/quiltt/quiltt-sdks/commit/5afca4a45f357afbb7f6af02088f86230f351e18)]:
  - @quiltt/core@4.0.0
  - @quiltt/react@4.0.0

## 3.9.7

### Patch Changes

- [#330](https://github.com/quiltt/quiltt-sdks/pull/330) [`e7b8e74`](https://github.com/quiltt/quiltt-sdks/commit/e7b8e74613f7725c6f2653be6d8ac0e06cce661d) Thanks [@zubairaziz](https://github.com/zubairaziz)! - Make OAuth Handling Safer

- Updated dependencies [[`e7b8e74`](https://github.com/quiltt/quiltt-sdks/commit/e7b8e74613f7725c6f2653be6d8ac0e06cce661d)]:
  - @quiltt/core@3.9.7
  - @quiltt/react@3.9.7

## 3.9.6

### Patch Changes

- [#328](https://github.com/quiltt/quiltt-sdks/pull/328) [`6b8751c`](https://github.com/quiltt/quiltt-sdks/commit/6b8751c981e9e74b347227bc9f427585d21870cd) Thanks [@zubairaziz](https://github.com/zubairaziz)! - Updated QuilttConnector OAuth handler

- Updated dependencies [[`6b8751c`](https://github.com/quiltt/quiltt-sdks/commit/6b8751c981e9e74b347227bc9f427585d21870cd)]:
  - @quiltt/react@3.9.6
  - @quiltt/core@3.9.6

## 3.9.5

### Patch Changes

- [#325](https://github.com/quiltt/quiltt-sdks/pull/325) [`62b7323`](https://github.com/quiltt/quiltt-sdks/commit/62b732371a8d57242170e0ae838baa4ca8e78059) Thanks [@zubairaziz](https://github.com/zubairaziz)! - Improve useSession and useStorage hooks

- Updated dependencies [[`62b7323`](https://github.com/quiltt/quiltt-sdks/commit/62b732371a8d57242170e0ae838baa4ca8e78059)]:
  - @quiltt/react@3.9.5
  - @quiltt/core@3.9.5

## 3.9.4

### Patch Changes

- [#321](https://github.com/quiltt/quiltt-sdks/pull/321) [`642ec0f`](https://github.com/quiltt/quiltt-sdks/commit/642ec0f34f2506672993b82785b5b5ddb5c69069) Thanks [@zubairaziz](https://github.com/zubairaziz)! - Bugfix: iOS WebView header drag behavior and scrolling

- Updated dependencies [[`642ec0f`](https://github.com/quiltt/quiltt-sdks/commit/642ec0f34f2506672993b82785b5b5ddb5c69069)]:
  - @quiltt/core@3.9.4
  - @quiltt/react@3.9.4

## 3.9.3

### Patch Changes

- [#319](https://github.com/quiltt/quiltt-sdks/pull/319) [`b97a814`](https://github.com/quiltt/quiltt-sdks/commit/b97a814b87b8bfec9f8b4bb155e1140724e441eb) Thanks [@zubairaziz](https://github.com/zubairaziz)! - No change to `@quiltt/react-native`. The component prop typings in this release were updated in `@quiltt/react`.

- Updated dependencies [[`b97a814`](https://github.com/quiltt/quiltt-sdks/commit/b97a814b87b8bfec9f8b4bb155e1140724e441eb)]:
  - @quiltt/react@3.9.3
  - @quiltt/core@3.9.3

## 3.9.2

### Patch Changes

- [#316](https://github.com/quiltt/quiltt-sdks/pull/316) [`de5d43e`](https://github.com/quiltt/quiltt-sdks/commit/de5d43e664a8bbb04595816718f5c645a9c3df27) Thanks [@rubendinho](https://github.com/rubendinho)! - Updated `main` param to `package.json` to improve analyzing the package.

- [#312](https://github.com/quiltt/quiltt-sdks/pull/312) [`11ba6a3`](https://github.com/quiltt/quiltt-sdks/commit/11ba6a3af1975349a63640bb99ed0e34ffee3f1c) Thanks [@zubairaziz](https://github.com/zubairaziz)! - Update session handling in QuilttAuthProvider

- Updated dependencies [[`de5d43e`](https://github.com/quiltt/quiltt-sdks/commit/de5d43e664a8bbb04595816718f5c645a9c3df27), [`3b789c9`](https://github.com/quiltt/quiltt-sdks/commit/3b789c9413ab2f9bdda965248ed7a8ccaf270172), [`11ba6a3`](https://github.com/quiltt/quiltt-sdks/commit/11ba6a3af1975349a63640bb99ed0e34ffee3f1c)]:
  - @quiltt/react@3.9.2
  - @quiltt/core@3.9.2

## 3.9.1

### Patch Changes

- Updated dependencies [[`86b39ac`](https://github.com/quiltt/quiltt-sdks/commit/86b39ac7015fcf21d1c1962df1a76f84c2af9801)]:
  - @quiltt/react@3.9.1
  - @quiltt/core@3.9.1

## 3.9.0

### Minor Changes

- [#307](https://github.com/quiltt/quiltt-sdks/pull/307) [`d0033cd`](https://github.com/quiltt/quiltt-sdks/commit/d0033cdbdaf33f9227afa55c9a6078156809a563) Thanks [@rubendinho](https://github.com/rubendinho)! - - Significantly reduce bundle size by migrating @apollo/client to "deep entrypoint import style"
  - Bump @apollo/client to v3.11.8

### Patch Changes

- [#305](https://github.com/quiltt/quiltt-sdks/pull/305) [`803a4d0`](https://github.com/quiltt/quiltt-sdks/commit/803a4d09e458ed2e72781fcd475ad5f9639f2bf2) Thanks [@zubairaziz](https://github.com/zubairaziz)! - Optimize connector WebView implementation

- Updated dependencies [[`803a4d0`](https://github.com/quiltt/quiltt-sdks/commit/803a4d09e458ed2e72781fcd475ad5f9639f2bf2), [`d0033cd`](https://github.com/quiltt/quiltt-sdks/commit/d0033cdbdaf33f9227afa55c9a6078156809a563)]:
  - @quiltt/react@3.9.0
  - @quiltt/core@3.9.0

## 3.8.2

### Patch Changes

- Updated dependencies [[`d1ceb66`](https://github.com/quiltt/quiltt-sdks/commit/d1ceb6648f4c2747988f8d6cacbee9946beaea0c)]:
  - @quiltt/react@3.8.2
  - @quiltt/core@3.8.2

## 3.8.1

### Patch Changes

- [#300](https://github.com/quiltt/quiltt-sdks/pull/300) [`a359810`](https://github.com/quiltt/quiltt-sdks/commit/a3598104565b4428beef9de37f85211e9caf465b) Thanks [@zubairaziz](https://github.com/zubairaziz)! - Make @quiltt/react-native ESM only

- Updated dependencies [[`a359810`](https://github.com/quiltt/quiltt-sdks/commit/a3598104565b4428beef9de37f85211e9caf465b)]:
  - @quiltt/react@3.8.1
  - @quiltt/core@3.8.1

## 3.8.0

### Minor Changes

- [#298](https://github.com/quiltt/quiltt-sdks/pull/298) [`134b294`](https://github.com/quiltt/quiltt-sdks/commit/134b294019c3bdbccc1f4b5cf9af38d43ea5b3ac) Thanks [@zubairaziz](https://github.com/zubairaziz)! - - Update dependencies
  - Update expo-react-native implementation
  - Reorganize test files
  - Fix security vulnerabilities

### Patch Changes

- Updated dependencies [[`134b294`](https://github.com/quiltt/quiltt-sdks/commit/134b294019c3bdbccc1f4b5cf9af38d43ea5b3ac)]:
  - @quiltt/react@3.8.0
  - @quiltt/core@3.8.0

## 3.7.4

### Patch Changes

- Updated dependencies [[`bff9d1f`](https://github.com/quiltt/quiltt-sdks/commit/bff9d1fb4f89c9c762de85ca0d8ee9a35dd10f7e)]:
  - @quiltt/react@3.7.4
  - @quiltt/core@3.7.4

## 3.7.3

### Patch Changes

- [#293](https://github.com/quiltt/quiltt-sdks/pull/293) [`f4b48e6`](https://github.com/quiltt/quiltt-sdks/commit/f4b48e6db199cae4e880202c28974b481890b7c6) Thanks [@rubendinho](https://github.com/rubendinho)! - Correct the React Native README's provider and Connector setup.

- Updated dependencies [[`f4b48e6`](https://github.com/quiltt/quiltt-sdks/commit/f4b48e6db199cae4e880202c28974b481890b7c6)]:
  - @quiltt/react@3.7.3
  - @quiltt/core@3.7.3

## 3.7.2

### Patch Changes

- [#284](https://github.com/quiltt/quiltt-sdks/pull/284) [`ccfc6a3`](https://github.com/quiltt/quiltt-sdks/commit/ccfc6a36ad465e73723d2286b37a377256c31b11) Thanks [@sirwolfgang](https://github.com/sirwolfgang)! - Internal: refresh the lockfile and align the Node version. No changes to the public API.

- Updated dependencies [[`ccfc6a3`](https://github.com/quiltt/quiltt-sdks/commit/ccfc6a36ad465e73723d2286b37a377256c31b11)]:
  - @quiltt/core@3.7.2
  - @quiltt/react@3.7.2

## 3.7.1

### Patch Changes

- [`524a0d7`](https://github.com/quiltt/quiltt-sdks/commit/524a0d7f83c92648522c7712b82619fcd72e56c8) Thanks [@sirwolfgang](https://github.com/sirwolfgang)! - Add missing opened Enum type

- Updated dependencies [[`524a0d7`](https://github.com/quiltt/quiltt-sdks/commit/524a0d7f83c92648522c7712b82619fcd72e56c8)]:
  - @quiltt/core@3.7.1
  - @quiltt/react@3.7.1

## 3.7.0

### Patch Changes

- Updated dependencies [[`0c5fd75`](https://github.com/quiltt/quiltt-sdks/commit/0c5fd757fa1f688f205431c21c98bb54ea6ea72a)]:
  - @quiltt/react@3.7.0
  - @quiltt/core@3.7.0

## 3.6.14

### Patch Changes

- Updated dependencies [[`0d9e43d`](https://github.com/quiltt/quiltt-sdks/commit/0d9e43d580d73279d7c078219749b000ebb59b02)]:
  - @quiltt/core@3.6.14
  - @quiltt/react@3.6.14

## 3.6.13

### Patch Changes

- Updated dependencies [[`be1f9be`](https://github.com/quiltt/quiltt-sdks/commit/be1f9be957ef1a7686e6a25807275186c8dd51b4)]:
  - @quiltt/core@3.6.13
  - @quiltt/react@3.6.13

## 3.6.12

### Patch Changes

- Updated dependencies [[`d684ade`](https://github.com/quiltt/quiltt-sdks/commit/d684ade520689d6207c699cea0681a9331f06069)]:
  - @quiltt/core@3.6.12
  - @quiltt/react@3.6.12

## 3.6.11

### Patch Changes

- [#271](https://github.com/quiltt/quiltt-sdks/pull/271) [`a9ea2a7`](https://github.com/quiltt/quiltt-sdks/commit/a9ea2a7c6592dd5245183996ce0d26ffb53f2ed9) Thanks [@zubairaziz](https://github.com/zubairaziz)! - Add 'rol' to private claims

- Updated dependencies [[`a9ea2a7`](https://github.com/quiltt/quiltt-sdks/commit/a9ea2a7c6592dd5245183996ce0d26ffb53f2ed9)]:
  - @quiltt/react@3.6.11
  - @quiltt/core@3.6.11

## 3.6.10

### Patch Changes

- [#268](https://github.com/quiltt/quiltt-sdks/pull/268) [`8a82094`](https://github.com/quiltt/quiltt-sdks/commit/8a82094a709d0d7e1478ec32142be33825323708) Thanks [@zubairaziz](https://github.com/zubairaziz)! - Migrate linter to Biome

- Updated dependencies [[`8a82094`](https://github.com/quiltt/quiltt-sdks/commit/8a82094a709d0d7e1478ec32142be33825323708)]:
  - @quiltt/react@3.6.10
  - @quiltt/core@3.6.10

## 3.6.9

### Patch Changes

- [#260](https://github.com/quiltt/quiltt-sdks/pull/260) [`6e80930`](https://github.com/quiltt/quiltt-sdks/commit/6e80930f84013f483e2c75fcb37a28dc4996dadc) Thanks [@zubairaziz](https://github.com/zubairaziz)! - Refactor QuilttConnector to remove URL allow list

- Updated dependencies [[`6e80930`](https://github.com/quiltt/quiltt-sdks/commit/6e80930f84013f483e2c75fcb37a28dc4996dadc)]:
  - @quiltt/core@3.6.9
  - @quiltt/react@3.6.9

## 3.6.8

### Patch Changes

- [#258](https://github.com/quiltt/quiltt-sdks/pull/258) [`dc97e95`](https://github.com/quiltt/quiltt-sdks/commit/dc97e95dfa73bc1ccf09add6af70e4f95a458fab) Thanks [@rubendinho](https://github.com/rubendinho)! - Add URLs to WebView allowList

- Updated dependencies [[`dc97e95`](https://github.com/quiltt/quiltt-sdks/commit/dc97e95dfa73bc1ccf09add6af70e4f95a458fab)]:
  - @quiltt/core@3.6.8
  - @quiltt/react@3.6.8

## 3.6.7

### Patch Changes

- [#256](https://github.com/quiltt/quiltt-sdks/pull/256) [`824e21e`](https://github.com/quiltt/quiltt-sdks/commit/824e21e14b4731e5ebb0d8bd3ba141ca7d9418e2) Thanks [@zubairaziz](https://github.com/zubairaziz)! - Add Google recaptcha to allowed URLs

- Updated dependencies [[`824e21e`](https://github.com/quiltt/quiltt-sdks/commit/824e21e14b4731e5ebb0d8bd3ba141ca7d9418e2)]:
  - @quiltt/react@3.6.7
  - @quiltt/core@3.6.7

## 3.6.5

### Patch Changes

- [#248](https://github.com/quiltt/quiltt-sdks/pull/248) [`d15297e`](https://github.com/quiltt/quiltt-sdks/commit/d15297e4dea40c90dab97d1f8e8797b5cfe8395c) Thanks [@sirwolfgang](https://github.com/sirwolfgang)! - Fix issue with loading Plaid's new Link

- Updated dependencies [[`d15297e`](https://github.com/quiltt/quiltt-sdks/commit/d15297e4dea40c90dab97d1f8e8797b5cfe8395c)]:
  - @quiltt/core@3.6.5
  - @quiltt/react@3.6.5

## 3.6.4

### Patch Changes

- [#246](https://github.com/quiltt/quiltt-sdks/pull/246) [`38f7904`](https://github.com/quiltt/quiltt-sdks/commit/38f79048e99dc617d700b62fd285623f9f2ae2fa) Thanks [@zubairaziz](https://github.com/zubairaziz)! - Export the Connector's URL check and OAuth handler from `utils/checkConnectorUrl` and `utils/handleOAuthUrl`, and accept a `testId` on the built-in `AndroidSafeAreaView`, `ErrorScreen` and `LoadingScreen` so a host app can target them in tests.

- Updated dependencies [[`38f7904`](https://github.com/quiltt/quiltt-sdks/commit/38f79048e99dc617d700b62fd285623f9f2ae2fa)]:
  - @quiltt/react@3.6.4
  - @quiltt/core@3.6.4

## 3.6.3

### Patch Changes

- [#240](https://github.com/quiltt/quiltt-sdks/pull/240) [`96556d4`](https://github.com/quiltt/quiltt-sdks/commit/96556d4e4d29b1a5623b78f60d97c49a974e44e8) Thanks [@zubairaziz](https://github.com/zubairaziz)! - Pre-transpile '@quiltt/react-native' code before publish

- Updated dependencies [[`96556d4`](https://github.com/quiltt/quiltt-sdks/commit/96556d4e4d29b1a5623b78f60d97c49a974e44e8)]:
  - @quiltt/core@3.6.3
  - @quiltt/react@3.6.3

## 3.6.2

### Patch Changes

- [#236](https://github.com/quiltt/quiltt-sdks/pull/236) [`85c0be1`](https://github.com/quiltt/quiltt-sdks/commit/85c0be16803381de5dbd89a7295e326228542080) Thanks [@zubairaziz](https://github.com/zubairaziz)! - Fix config loading

- Updated dependencies [[`85c0be1`](https://github.com/quiltt/quiltt-sdks/commit/85c0be16803381de5dbd89a7295e326228542080)]:
  - @quiltt/core@3.6.2
  - @quiltt/react@3.6.2

## 3.6.1

### Patch Changes

- Updated dependencies [[`7a119af`](https://github.com/quiltt/quiltt-sdks/commit/7a119af8b0ba826b8df81f5eb242c002379b4e56)]:
  - @quiltt/core@3.6.1
  - @quiltt/react@3.6.1

## 3.6.0

### Patch Changes

- Updated dependencies [[`f688563`](https://github.com/quiltt/quiltt-sdks/commit/f6885635d989fb75918cb13e449ca0eec60850fc), [`f688563`](https://github.com/quiltt/quiltt-sdks/commit/f6885635d989fb75918cb13e449ca0eec60850fc)]:
  - @quiltt/core@3.6.0
  - @quiltt/react@3.6.0

## 3.5.6

### Patch Changes

- Updated dependencies [[`8c5041c`](https://github.com/quiltt/quiltt-sdks/commit/8c5041c1670fd7dbfed06355c06888256ce84b08)]:
  - @quiltt/react@3.5.6
  - @quiltt/core@3.5.6

## 3.5.5

### Patch Changes

- [#218](https://github.com/quiltt/quiltt-sdks/pull/218) [`7dd42db`](https://github.com/quiltt/quiltt-sdks/commit/7dd42dbc744805d68fbff8fbed73a4bd68022b44) Thanks [@tom-quiltt](https://github.com/tom-quiltt)! - Fix changeset md to release packages

- [#213](https://github.com/quiltt/quiltt-sdks/pull/213) [`5648e3c`](https://github.com/quiltt/quiltt-sdks/commit/5648e3c91d572d97ad88115710ab840b98e1d469) Thanks [@zubairaziz](https://github.com/zubairaziz)! - Add exported files to '@quiltt/react-native'"

- [#210](https://github.com/quiltt/quiltt-sdks/pull/210) [`e57fdb8`](https://github.com/quiltt/quiltt-sdks/commit/e57fdb8c21e90b6a3492bc7a0c858031384caebf) Thanks [@zubairaziz](https://github.com/zubairaziz)! - Migrate bundler to 'bunchee'

- [#215](https://github.com/quiltt/quiltt-sdks/pull/215) [`c36abb4`](https://github.com/quiltt/quiltt-sdks/commit/c36abb47cffea3d754fd243b321f2ae50518c297) Thanks [@tom-quiltt](https://github.com/tom-quiltt)! - Remove React Native SDK about:srcdoc warning

- [#216](https://github.com/quiltt/quiltt-sdks/pull/216) [`2895899`](https://github.com/quiltt/quiltt-sdks/commit/289589913c55f8dad2e818d71c4be39c93e5a52a) Thanks [@tom-quiltt](https://github.com/tom-quiltt)! - Fix release changeset command

- Updated dependencies [[`7dd42db`](https://github.com/quiltt/quiltt-sdks/commit/7dd42dbc744805d68fbff8fbed73a4bd68022b44), [`5648e3c`](https://github.com/quiltt/quiltt-sdks/commit/5648e3c91d572d97ad88115710ab840b98e1d469), [`e57fdb8`](https://github.com/quiltt/quiltt-sdks/commit/e57fdb8c21e90b6a3492bc7a0c858031384caebf), [`c36abb4`](https://github.com/quiltt/quiltt-sdks/commit/c36abb47cffea3d754fd243b321f2ae50518c297), [`2895899`](https://github.com/quiltt/quiltt-sdks/commit/289589913c55f8dad2e818d71c4be39c93e5a52a)]:
  - @quiltt/core@3.5.5
  - @quiltt/react@3.5.5

## 3.5.4

### Patch Changes

- [#209](https://github.com/quiltt/quiltt-sdks/pull/209) [`6c5aa5f`](https://github.com/quiltt/quiltt-sdks/commit/6c5aa5fb0212f9dce84e71fe91e2182f463f7318) Thanks [@tom-quiltt](https://github.com/tom-quiltt)! - Expose Institutions to React Native API

- Updated dependencies [[`6c5aa5f`](https://github.com/quiltt/quiltt-sdks/commit/6c5aa5fb0212f9dce84e71fe91e2182f463f7318)]:
  - @quiltt/react@3.5.4
  - @quiltt/core@3.5.4

## 3.5.3

### Patch Changes

- [#197](https://github.com/quiltt/quiltt-sdks/pull/197) [`8d9f24c`](https://github.com/quiltt/quiltt-sdks/commit/8d9f24c59102db5dc665195a6145cfac2c80e2c0) Thanks [@rubendinho](https://github.com/rubendinho)! - Correct the relative repository links in the READMEs.

- Updated dependencies [[`ee42bf1`](https://github.com/quiltt/quiltt-sdks/commit/ee42bf137db1029807df49f66ff7e57117e8ace9), [`8d9f24c`](https://github.com/quiltt/quiltt-sdks/commit/8d9f24c59102db5dc665195a6145cfac2c80e2c0)]:
  - @quiltt/react@3.5.3
  - @quiltt/core@3.5.3

## 3.5.2

### Patch Changes

- [#202](https://github.com/quiltt/quiltt-sdks/pull/202) [`42705f0`](https://github.com/quiltt/quiltt-sdks/commit/42705f0e01b0adb35ab627697169433e1065a8f0) Thanks [@sirwolfgang](https://github.com/sirwolfgang)! - Expose Institutions to React API

- Updated dependencies [[`42705f0`](https://github.com/quiltt/quiltt-sdks/commit/42705f0e01b0adb35ab627697169433e1065a8f0)]:
  - @quiltt/react@3.5.2
  - @quiltt/core@3.5.2

## 3.5.1

### Patch Changes

- [#200](https://github.com/quiltt/quiltt-sdks/pull/200) [`0a07431`](https://github.com/quiltt/quiltt-sdks/commit/0a07431ff936e6cd4fd3aeee66bba1fec21f6624) Thanks [@sirwolfgang](https://github.com/sirwolfgang)! - No change to `@quiltt/react-native`. The Connector option type fix in this release landed in `@quiltt/core`.

- Updated dependencies [[`0a07431`](https://github.com/quiltt/quiltt-sdks/commit/0a07431ff936e6cd4fd3aeee66bba1fec21f6624)]:
  - @quiltt/react@3.5.1
  - @quiltt/core@3.5.1

## 3.5.0

### Patch Changes

- Updated dependencies [[`c65d87a`](https://github.com/quiltt/quiltt-sdks/commit/c65d87a8316dbec82635a0c4108714de7bbd082b)]:
  - @quiltt/react@3.5.0
  - @quiltt/core@3.5.0

## 3.4.1

### Patch Changes

- [#195](https://github.com/quiltt/quiltt-sdks/pull/195) [`6c36908`](https://github.com/quiltt/quiltt-sdks/commit/6c36908678cb46d5f6a0c7438e0ed48889cabf79) Thanks [@tom-quiltt](https://github.com/tom-quiltt)! - Report preflight error before sending connectorUrl to webview

- Updated dependencies [[`6c36908`](https://github.com/quiltt/quiltt-sdks/commit/6c36908678cb46d5f6a0c7438e0ed48889cabf79)]:
  - @quiltt/react@3.4.1
  - @quiltt/core@3.4.1

## 3.4.0

### Minor Changes

- [#191](https://github.com/quiltt/quiltt-sdks/pull/191) [`58c8f0c`](https://github.com/quiltt/quiltt-sdks/commit/58c8f0c5265dfa379263225baafb4552067514c6) Thanks [@tom-quiltt](https://github.com/tom-quiltt)! - Add agent QSP for analytic

### Patch Changes

- Updated dependencies [[`58c8f0c`](https://github.com/quiltt/quiltt-sdks/commit/58c8f0c5265dfa379263225baafb4552067514c6)]:
  - @quiltt/react@3.4.0
  - @quiltt/core@3.4.0

## 3.3.10

### Patch Changes

- [#190](https://github.com/quiltt/quiltt-sdks/pull/190) [`21ead66`](https://github.com/quiltt/quiltt-sdks/commit/21ead662e7626f906562f952c9d1c0bc2c859985) Thanks [@tom-quiltt](https://github.com/tom-quiltt)! - Fix Android App with Chase app installed not able to launch Chase app

- Updated dependencies [[`21ead66`](https://github.com/quiltt/quiltt-sdks/commit/21ead662e7626f906562f952c9d1c0bc2c859985)]:
  - @quiltt/core@3.3.10
  - @quiltt/react@3.3.10

## 3.3.9

### Patch Changes

- [#187](https://github.com/quiltt/quiltt-sdks/pull/187) [`02f37cd`](https://github.com/quiltt/quiltt-sdks/commit/02f37cda97f501f2d77601d0fd6b7fbbd1c71431) Thanks [@rubendinho](https://github.com/rubendinho)! - Export Quiltt config

- Updated dependencies [[`02f37cd`](https://github.com/quiltt/quiltt-sdks/commit/02f37cda97f501f2d77601d0fd6b7fbbd1c71431)]:
  - @quiltt/react@3.3.9
  - @quiltt/core@3.3.9

## 3.3.8

### Patch Changes

- [#185](https://github.com/quiltt/quiltt-sdks/pull/185) [`a3452da`](https://github.com/quiltt/quiltt-sdks/commit/a3452da3c7604902b5917e1f838e2dced42b708c) Thanks [@rubendinho](https://github.com/rubendinho)! - Fix Vite build error

- Updated dependencies [[`a3452da`](https://github.com/quiltt/quiltt-sdks/commit/a3452da3c7604902b5917e1f838e2dced42b708c)]:
  - @quiltt/react@3.3.8
  - @quiltt/core@3.3.8

## 3.3.7

### Patch Changes

- 13bdf9f: Fix URL and atob polyfill
- Updated dependencies [13bdf9f]
  - @quiltt/core@3.3.7
  - @quiltt/react@3.3.7

## 3.3.6

### Patch Changes

- bb47eb5: Retry GraphQL requests on Network Errors
- Updated dependencies [bb47eb5]
  - @quiltt/core@3.3.6
  - @quiltt/react@3.3.6

## 3.3.5

### Patch Changes

- f633be3: [Internal] Rename Deployments to Clients in Auth
- Updated dependencies [f633be3]
  - @quiltt/core@3.3.5
  - @quiltt/react@3.3.5

## 3.3.4

### Patch Changes

- b659537: Fix MX OAuth and move some lib into peer dependencies
- Updated dependencies [b659537]
  - @quiltt/core@3.3.4
  - @quiltt/react@3.3.4

## 3.3.3

### Patch Changes

- 48a50d0: Fix handle plaid oauth link bug
- Updated dependencies [48a50d0]
  - @quiltt/core@3.3.3
  - @quiltt/react@3.3.3

## 3.3.2

### Patch Changes

- 4a9118b: React Native sdk to support Plaid Oauth url
- Updated dependencies [4a9118b]
  - @quiltt/core@3.3.2
  - @quiltt/react@3.3.2

## 3.3.1

### Patch Changes

- 9bfbc03: Match eventType with MessageType in react native sdk
- Updated dependencies [9bfbc03]
  - @quiltt/core@3.3.1
  - @quiltt/react@3.3.1

## 3.3.0

### Minor Changes

- 2a6410f: Add profileId to ConnectorSDKCallbackMetadata

### Patch Changes

- Updated dependencies [2a6410f]
  - @quiltt/core@3.3.0
  - @quiltt/react@3.3.0

## 3.2.2

### Patch Changes

- 9f3783a: Fix React Native package entry point
- Updated dependencies [9f3783a]
  - @quiltt/core@3.2.2
  - @quiltt/react@3.2.2

## 3.2.1

### Patch Changes

- 31b7543: Drop react-native-url-polyfill
- Updated dependencies [31b7543]
  - @quiltt/core@3.2.1
  - @quiltt/react@3.2.1

## 3.2.0

### Minor Changes

- 07bc9f3: Release React Native SDK

### Patch Changes

- Updated dependencies [07bc9f3]
  - @quiltt/core@3.2.0
  - @quiltt/react@3.2.0
