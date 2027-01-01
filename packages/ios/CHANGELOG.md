# @quiltt/ios

## 6.4.2

## 6.4.1

### Patch Changes

- [#662](https://github.com/quiltt/quiltt-sdks/pull/662) [`416b954`](https://github.com/quiltt/quiltt-sdks/commit/416b9544ebb2915362ee46929d0df8a972bd3461) Thanks [@zubairaziz](https://github.com/zubairaziz)! - Fix OAuth and app launcher URLs losing nested parameters when an SDK decoded them more than once

  - **Fixed** — `@quiltt/react-native`, `@quiltt/flutter` and `@quiltt/capacitor` open a bank's OAuth URL exactly as the Connector sent it, so a parameter inside a nested `redirect_uri` no longer moves into the outer URL. Flutter mishandled the format the Connector uses for MX OAuth.
  - **Fixed** — An app launcher URL whose query carries escaped values now reaches the Connector intact on every platform, and on iOS a `+` in it is no longer read as a space.
  - **Fixed** — `@quiltt/capacitor` passes OAuth callback parameters such as `state` to the Connector without decoding their escaped characters.
  - **Fixed** — `@quiltt/android` no longer opens a Navigate URL with a malformed escape after substituting replacement characters for it.
  - **Added** — `@quiltt/core/utils` exports `resolveEncodedUrl` and `hasUrlScheme`, which `@quiltt/react-native` and `@quiltt/capacitor` now share.

## 6.4.0

### Patch Changes

- [#653](https://github.com/quiltt/quiltt-sdks/pull/653) [`d58a36a`](https://github.com/quiltt/quiltt-sdks/commit/d58a36a747b2aa2c209d948a012dc9fc60f11489) Thanks [@zubairaziz](https://github.com/zubairaziz)! - Surface why the Connector could not open an institution in `onExitError` metadata on mobile. `metadata.error` now carries `{ code, message }` from the Connector's `errorCode` (`feature_not_enabled`, `institution_unresolvable`), keeps codes it does not know, defers to a startup `reason` when both are present, and maps startup reasons to timeout and load-failure messages. `ConnectorSDKCallbackError.code` in `@quiltt/core` now accepts these codes and any other string, and `getConnectorSDKErrorMessage` maps an error code to its message.

## 6.3.3

### Patch Changes

- [#639](https://github.com/quiltt/quiltt-sdks/pull/639) [`5cd3614`](https://github.com/quiltt/quiltt-sdks/commit/5cd3614a9ba6b6e3898f207e00f9a150e5384bb5) Thanks [@zubairaziz](https://github.com/zubairaziz)! - Hand session changes to the open iOS Connector. `QuilttConnector.authenticate(token:)` now takes an optional token and updates a Connector that is already loaded, and passing `nil` signs it out, including a session the user started inside the Connector and after the Connector reloads. The options script now posts only to the Connector origin, quotes in values no longer break it, and a repeat `Load` in the same page no longer fails to deliver the options

## 6.3.2

## 6.3.1

## 6.3.0

## 6.2.0

## 6.1.6

## 6.1.5

## 6.1.4

## 6.1.3

## 6.1.2

### Patch Changes

- [#552](https://github.com/quiltt/quiltt-sdks/pull/552) [`54a7d8b`](https://github.com/quiltt/quiltt-sdks/commit/54a7d8b717a15e76f4c641ef87d8d5ecbda9e45e) Thanks [@zubairaziz](https://github.com/zubairaziz)! - Fix OAuth handoff aborting on some Android 11+ devices when the URL-open preflight misreports. The mobile SDKs no longer treat `canOpenURL`/`canLaunchUrl`/`resolveActivity` as authoritative — they attempt to open the OAuth URL directly and fire `onExitError` only when the open itself fails, so bank redirects succeed on devices where package-visibility filtering would otherwise abort the flow.

## 6.1.1

## 6.1.0

## 6.0.2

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

## 6.0.0

## 5.3.0

### Minor Changes

- [#470](https://github.com/quiltt/quiltt-sdks/pull/470) [`0669bd0`](https://github.com/quiltt/quiltt-sdks/commit/0669bd08048010791008f62b5368ee3a5beeb7d0) Thanks [@zubairaziz](https://github.com/zubairaziz)! - Expose `themeMode` prop on all Connector SDK components

  Add a new `themeMode` prop (`'light' | 'dark' | 'auto'`) to control the Connector UI color scheme across all SDKs. Passed as `quiltt-theme-mode` HTML attribute (web) or `theme_mode` URL parameter (mobile). Resolves with priority: SDK override → Dashboard default → `'light'`.

## 5.2.5

### Patch Changes

- [#460](https://github.com/quiltt/quiltt-sdks/pull/460) [`30d2745`](https://github.com/quiltt/quiltt-sdks/commit/30d2745186a38356ec6ecdce32dc70577c4262a3) Thanks [@zubairaziz](https://github.com/zubairaziz)! - Fix OAuth URL double-encoding validation bug in Android and iOS SDKs. URLs arriving double-encoded from OAuth providers now normalize correctly before HTTPS validation, allowing OAuth flows to launch successfully in the browser.

## 5.2.4

## 5.2.3

## 5.2.2

### Patch Changes

- [#444](https://github.com/quiltt/quiltt-sdks/pull/444) [`ac582f5`](https://github.com/quiltt/quiltt-sdks/commit/ac582f5313c206765b17ebaacd6d50327130a552) Thanks [@zubairaziz](https://github.com/zubairaziz)! - Internal: re-run the release. No changes to the iOS SDK.

## 5.2.1

### Patch Changes

- [#436](https://github.com/quiltt/quiltt-sdks/pull/436) [`4062b87`](https://github.com/quiltt/quiltt-sdks/commit/4062b87e6868b253bd2e878a2d64c754ed9dbf41) Thanks [@zubairaziz](https://github.com/zubairaziz)! - Added integration tests across all SDK packages (React, Vue, Capacitor React/Vue, React Native, Android, Flutter, and iOS) and validated consistent connector behavior
