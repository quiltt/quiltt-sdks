---
"@quiltt/core": patch
"@quiltt/react-native": patch
"@quiltt/capacitor": patch
"@quiltt/android": patch
"@quiltt/flutter": patch
"@quiltt/ios": patch
---

Fix OAuth and app launcher URLs losing nested parameters when an SDK decoded them more than once

- **Fixed** — `@quiltt/react-native`, `@quiltt/flutter` and `@quiltt/capacitor` open a bank's OAuth URL exactly as the Connector sent it, so a parameter inside a nested `redirect_uri` no longer moves into the outer URL. Flutter mishandled the format the Connector uses for MX OAuth.
- **Fixed** — An app launcher URL whose query carries escaped values now reaches the Connector intact on every platform, and on iOS a `+` in it is no longer read as a space.
- **Fixed** — `@quiltt/capacitor` passes OAuth callback parameters such as `state` to the Connector without decoding their escaped characters.
- **Fixed** — `@quiltt/android` no longer opens a Navigate URL with a malformed escape after substituting replacement characters for it.
- **Added** — `@quiltt/core/utils` exports `resolveEncodedUrl` and `hasUrlScheme`, which `@quiltt/react-native` and `@quiltt/capacitor` now share.
