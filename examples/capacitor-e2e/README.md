# Capacitor native E2E

Shared native test cases for the Capacitor example apps,
[`capacitor-react`](../capacitor-react) and [`capacitor-vue`](../capacitor-vue). CI
runs every flow in [`maestro/`](./maestro) against both apps on an Android emulator
and an iOS Simulator (`Native E2E` jobs in
[`tests-integration-capacitor.yml`](../../.github/workflows/tests-integration-capacitor.yml)).
To add a case, add a flow to `maestro/`. It then runs in all four app × platform
cells, without a new app or job.

The flows cover what a browser test can't: what a native WebView does when the
Connector hands off to the system browser for bank OAuth, and how it returns. They
run against local fixtures, with no live Connector, institution or bank
credentials.

## Cases

| Flow | What it checks |
| --- | --- |
| [`popup-handoff.yaml`](./maestro/popup-handoff.yaml) | What the platform does when a cross-origin frame calls `window.open` on a tap: hands off to the system browser, blocks it, or navigates the app's WebView in place |
| [`connector-oauth.yaml`](./maestro/connector-oauth.yaml) | The real `QuilttConnector` component through an OAuth round trip: browser handoff, return through the app's launcher URL to the still-mounted Connector, and `onExitSuccess` |
| [`connector-oauth-nested.yaml`](./maestro/connector-oauth-nested.yaml) | The same round trip with nested URLs: the launcher URL keeps its own encoded query, the SDK removes the Connector's encoding from a bank URL whose `redirect_uri` has a query, and the callback keeps every value |

### Popup verdicts

The probe's verdict shows both in the app and on the landed page, whichever app is
in front:

- `RESULT: handoff`: the system browser opened the popup target
- `RESULT: blocked`: `window.open` opened nothing
- `RESULT: navigated`: the app's WebView loaded the popup target itself, in
  place or in a new WebView, instead of handing it to the system browser

`handoff` is only recorded for a backgrounding that happens after the frame
announces a popup attempt, so a browser prompt or system dialog that backgrounds
the app earlier can't stand in for a real handoff.

| Platform | Pinned verdict | Grounding |
| --- | --- | --- |
| iOS (Simulator) | `handoff` | Pinned and passing in CI for both apps. WKWebView sends the popup to Capacitor, which opens it with `UIApplication.open`, and Safari loads it. |
| Android (emulator, API 34) | `handoff` | Pinned and passing in CI for both apps. Logcat shows the app sending `ACTION_VIEW` for the popup URL to Chrome, and the fixture server logs Chrome fetching the landed page. |

`blocked` or `navigated` would mean Inline mode can't start bank OAuth on that
platform.

### OAuth round trip

1. The app renders `QuilttConnector` with `connectorId="fixture"`. The SDK loads
   `https://fixture.quiltt.app`, which CI points at
   [`fixtures/connector.html`](./fixtures/connector.html). That fixture
   Connector uses the same message contract as the hosted one.
2. Tapping **Connect fixture bank** makes the fixture Connector send `Navigate`.
   The SDK's native plugin opens [`fixtures/bank.html`](./fixtures/bank.html) in
   the system browser.
3. **Approve and return to app** follows the app's launcher URL,
   `quiltt-capacitor-e2e://oauth/callback?next=…&code=…&state=…`, back into the app.
4. The plugin delivers the URL to the mounted component. The component posts it
   to the Connector frame, which completes only if the `state` matches the one it
   generated when it loaded. A Connector that reloaded on the way back reports
   "never started OAuth" and fires `onExitError`.
5. The app's `onExitSuccess` handler logs `Inline ExitSuccess: conn_fixture_…`.

The nested case sends the bank URL through the same steps with the values a single
extra decode breaks. The launcher URL's `next` holds an encoded path and query. The
bank's `redirect_uri` adds `step` and `member` to the launcher URL, `scope` has a
space and `state` ends in `+nested`. **Nested bank, encoded once** sends that URL
encoded once, as the hosted Connector does for some institutions, and **Nested
bank, encoded twice** sends it encoded twice. The fixture Connector shows
"Launcher URL intact", the bank shows "Nested redirect intact", and the Connector
checks the returned values before it completes. Each reports what broke instead.

Out of scope: the launcher URL is a custom scheme. A real app should use an HTTPS
Universal Link (iOS) or verified App Link (Android). Verifying those needs a domain
that serves `apple-app-site-association` or `assetlinks.json`, plus signing, so
this suite can't exercise the OS handing a verified HTTPS link to the app. The
part this suite does cover is the same whichever link type returns: the plugin
delivers the URL to the mounted component, which completes OAuth.

A full OAuth round trip against a real institution on physical devices is tracked
separately.

## Emulator flake handling

Flows force-stop the app between cases (`common/launch-app.yaml`) rather than
starting it with `clearState: true`. Clearing app data on the Android emulator
rebinds the WebView's process to Play Services providers while Play Services is
settling, and the system then kills the app under test:

```
ActivityManager: Killing …/u0a192 (adj 0): depends on provider
com.google.android.gms/.fonts.provider.FontsProvider in dying proc
com.google.android.gms.persistent (adj -10000)
```

A force-stop is enough: CI installs the APK on a fresh emulator, the new process
reloads the WebView from the bundle, and neither the apps nor the fixtures persist
state on disk. The shared waits (`common/wait-for.yaml`) also allow for a cold
WebView whose renderer can take over a minute to paint on the emulator, and the
Android job retries the flows once before failing.

## Layout

- `fixtures/`: pages served to the device. The popup probe frame and landed page
  and the fixture bank use plain HTTP on port 8973. The fixture Connector uses
  HTTPS on port 443.
- `harness/popupProbe.ts`: the probe UI. Both apps mount it when built with
  `VITE_QUILTT_E2E=true`. It uses no framework, so the two apps share one
  definition.
- `maestro/`: one flow per case. Shared steps live in `maestro/common/`;
  `common/launch-app.yaml` force-stops the app between cases instead of clearing
  its data (see [Emulator flake handling](#emulator-flake-handling)).
- `scripts/`:
  - `make-fixture-certs.sh` creates a throwaway CA and a certificate for
    `fixture.quiltt.app`, per run.
  - `serve-fixtures.mjs` serves `fixtures/` and logs each request;
    `wait-for-fixtures.mjs` waits for it and checks the certificate against the CA.
  - `prepare-native.mjs` adds the launcher URL scheme to the generated native
    project. On Android it also adds debug-only trust in the fixture CA.
  - `android-emulator-setup.sh` settles the emulator, skips Chrome's first run,
    and maps `fixture.quiltt.app` to the host in the app's WebView.
  - `run-android-flows.sh` runs the flows on the booted emulator, retrying once
    after an emulator flake before collecting diagnostics and failing.
  - `android-diagnostics.sh` prints visible text, WebView logs, intents and
    fixture requests when an Android run fails.

## Fixture setup per platform

| | Android emulator | iOS Simulator |
| --- | --- | --- |
| Fixture host from the device | `10.0.2.2` | `localhost` |
| `fixture.quiltt.app` resolves through | WebView `--host-resolver-rules` | `/etc/hosts` on the runner |
| Fixture CA trusted through | Debug network security config | `simctl keychain add-root-cert` |
| Popup probe frame | Needs `android.allowMixedContent` (E2E builds only), because the app runs at `https://localhost` | Loads as is |

None of this ships: the native projects are generated in CI and never committed,
and `allowMixedContent` is only set when `VITE_QUILTT_E2E=true`.

## Running locally

From an example app directory, with the packages built:

```bash
export VITE_QUILTT_E2E=true VITE_QUILTT_CONNECTOR_ID=fixture \
  VITE_APP_LAUNCHER_URL='quiltt-capacitor-e2e://oauth/callback?next=%2Faccounts%3Ftab%3Dlinked%26sort%3Dnew'
../capacitor-e2e/scripts/make-fixture-certs.sh /tmp/capacitor-e2e-certs
pnpm run build
pnpm exec cap add android   # or ios
node ../capacitor-e2e/scripts/prepare-native.mjs android \
  --scheme quiltt-capacitor-e2e --ca /tmp/capacitor-e2e-certs/ca.pem
pnpm exec cap sync android
```

Then serve the fixtures, map the fixture host and trust the CA as the workflow
does, and run
`maestro test ../capacitor-e2e/maestro -e APP_ID=<app id> -e EXPECTED_POPUP_VERDICT="RESULT: handoff"`.
