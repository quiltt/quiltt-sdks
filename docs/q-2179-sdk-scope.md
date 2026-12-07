# Q-2179 SDK scope checklist (temporary)

Placeholder so the draft PR has a diff. Delete this file before marking the PR ready.

Covers only `quiltt/quiltt-sdks` work. Docs changes in `quiltt/quiltt` are tracked separately.

## Confirmed SDK changes

- [ ] Q-2189: Update the `themeMode` JSDoc default in `@quiltt/core` and `@quiltt/react`
- [ ] Q-2190: Remove manual `handleOAuthCallback` forwarding and the generic callback comment from the React Native `README.md`
- [ ] Q-2191: Remove the unreachable Plaid OAuth catch-all in React Native `QuilttConnector`
- [ ] Q-2192: Use HTTPS Universal Links and App Links consistently in the Capacitor `README.md`
- [ ] Q-2193: Resolve the unreachable Capacitor `Navigate` → `openUrl` path (blocked on iOS and Android device testing)
- [ ] Q-2194: Deprecate or support `handleOAuthCallback` in React Native and Capacitor
- [ ] Q-2195: Remove or wire up `onOpen` in React Native and Capacitor props
- [ ] Q-2196: Fix the Flutter `README.md` `_setConnectionId` samples and callback guidance

## Conditional SDK changes

- [ ] Q-2188: React `README.md`, only if it repeats the wrong hook signature or callback guidance
- [ ] Q-2197: Android, iOS and Flutter `README.md` install details, only where they differ from the SDK
- [ ] Q-2198: SDK reconnect-ID fallback cleanup, only after the Connector sends the ID on every exit
