# Quiltt React Native Expo Example

This Expo app demonstrates how to integrate `@quiltt/react-native` in a React Native project.

For more information about Quiltt and the available packages, see:

- [Main Repository README](../../README.md)
- [@quiltt/react-native Documentation](../../packages/react-native#readme)
- [Quiltt Developer Docs](https://quiltt.dev)

## Getting Started

From the repository root:

```bash
cd examples/react-native-expo
cp .env.example .env
pnpm install
pnpm run dev
```

You can also use:

```bash
pnpm run start
```

## Environment

Set these values in `.env` for real Quiltt testing:

- `EXPO_PUBLIC_QUILTT_CLIENT_ID`
- `EXPO_PUBLIC_QUILTT_AUTH_TOKEN`
- `EXPO_PUBLIC_CONNECTOR_ID`
- `EXPO_PUBLIC_APP_LAUNCHER_URL` (must be an `https://` app link)
- `EXPO_PUBLIC_INSTITUTION_SEARCH_TERM` (optional default search term)

## Native Projects

The `ios/` and `android/` projects are **committed** to the repository and serve
as the single source of truth. Do not run `expo prebuild` as part of any
automated build — it regenerates the native projects from the Expo template and
would churn the committed files (and drop hand-applied settings like the debug
network-security config and the Gradle build cache).

When `app.json`, config plugins, or Expo/React Native dependencies change native
output, regenerate deliberately and commit the resulting delta:

```bash
pnpm run native:prebuild       # CI=1 expo prebuild
pnpm run native:prebuild:clean # CI=1 expo prebuild --clean
```

The package intentionally has no `build`/`prebuild` npm scripts, so root
`pnpm build` skips it and never touches the native projects.

## Run Targets

Open on iOS Simulator (macOS + Xcode installed):

```bash
pnpm run ios
```

Open on Android emulator (Android Studio installed):

```bash
pnpm run android
```

Run on web:

```bash
pnpm run web
```

## E2E Tests (Maestro)

End-to-end UI tests use [Maestro](https://maestro.mobile.dev), a black-box,
accessibility-driven tool that runs the same flows on both iOS and Android with
no in-app test instrumentation. Flows are plain YAML under `maestro/`:

- `connector-flow.yaml` — launch the app, drive the Quiltt connector
  (email/passcode entry) to a ready state, and confirm its Load and Exit events
  reach the app without a startup timeout.
- `oauth-callback-flow.yaml` — launch the app, simulate an OAuth callback
  redirect, and confirm the connector reaches a ready state.
- `provider-token-validation.yaml` — drive the provider-token harness
  ([`EXPO_PUBLIC_QUILTT_E2E=true`](#provider-token-harnesses)) and confirm a
  superseded token check cannot write the previous account's session while the
  next token validates.
- `connector-provider-token.yaml` — sign in through the Connector itself, then
  start an unvalidated provider token and confirm the Connector is signed out
  while the check is pending instead of keeping the previous account.
- `fixture-oauth-encoding.yaml` — iOS only. Run the Connector against the
  [fixture Connector](#fixture-connector) and confirm nested launcher and bank
  URLs reach the Connector and Safari intact.

Install the Maestro CLI first:

```bash
brew install maestro
```

Build a Debug app for the simulator/emulator you're targeting:

```bash
pnpm run build:ios     # requires macOS + Xcode
pnpm run build:android # requires an Android SDK
```

Run the connector flow:

```bash
pnpm run test:maestro:connector
```

Run the OAuth callback handoff simulation:

```bash
pnpm run test:maestro:oauth
```

Run the provider-token validation flow (start Metro with
`EXPO_PUBLIC_QUILTT_E2E=true`):

```bash
pnpm run test:maestro:provider-token
```

Run the Connector provider-token flow (also needs Metro with
`EXPO_PUBLIC_QUILTT_E2E=true`):

```bash
pnpm run test:maestro:connector-provider-token
```

Run the fixture Connector flow on the iOS Simulator (needs Metro with
`EXPO_PUBLIC_QUILTT_E2E=true` and the fixture setup below):

```bash
pnpm run test:maestro:fixture-oauth
```

Run all Maestro flows in the folder:

```bash
pnpm run test:maestro
```

### Provider token harnesses

Both provider-token flows open harness routes that are available when Metro
starts with `EXPO_PUBLIC_QUILTT_E2E=true`:

- `provider-token-validation.yaml` opens `myapp://provider-token-e2e`. It
  renders two fixture provider tokens whose session-introspection requests are
  held until the flow releases them, so the flow can answer an older token's
  check after a newer token's check has started.
- `connector-provider-token.yaml` opens `myapp://connector-session-e2e`. It
  renders the Connector with no SDK session so the user signs in through the
  Connector, then holds a provider token's check to confirm the Connector signs
  out while the check is pending.

### Fixture Connector

`fixture-oauth-encoding.yaml` opens `myapp://fixture-connector-e2e`, which renders
the Connector with `connectorId="fixture"` and a launcher URL that carries its own
encoded query. The SDK loads `https://fixture.quiltt.app`, served from the
Capacitor suite's [fixture Connector](../capacitor-e2e/fixtures/connector.html).
The fixture shows "Launcher URL intact" when the SDK passed the launcher URL
unchanged. Its nested bank buttons send a bank URL whose `redirect_uri` has a
query, encoded once or twice, and the fixture bank in Safari shows "Nested
redirect intact" when the SDK opened it as built. The flow stops there: Expo
Router, not the SDK, handles the return deep link.

To run it locally, serve the fixtures as the iOS job does: from
`examples/capacitor-e2e`, create certificates with
`scripts/make-fixture-certs.sh`, map `127.0.0.1 fixture.quiltt.app` in
`/etc/hosts`, start `scripts/serve-fixtures.mjs` with the certificate, and trust
the CA with `xcrun simctl keychain <device> add-root-cert`.

The flow is not run on Android yet. The emulator would need to trust the fixture
CA in both the WebView and OkHttp, and to resolve `fixture.quiltt.app` for the
SDK's preflight request, which the WebView's host resolver rules do not cover.

## Notes

- iOS/Android targets require native toolchains and emulator/simulator setup.
- The app source is under `src/`.
- Expo Go can be used by scanning the QR code shown by `pnpm run dev`.

## Related Docs

- [Main Repository README](../../README.md)
- [@quiltt/react-native Documentation](../../packages/react-native#readme)
- [Quiltt Developer Docs](https://quiltt.dev)
