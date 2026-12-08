# Capacitor provider sandbox smoke test (Finicity first)

A manual, on-device smoke test of bank OAuth through the `@quiltt/capacitor`
Inline Connector. It runs the [`capacitor-react`](../../capacitor-react) and
[`capacitor-vue`](../../capacitor-vue) example apps on **signed physical iOS and
Android devices**, against a **deployed sandbox environment** and **Finicity's
sandbox**. It isn't part of CI.

The [fixture matrix](../README.md) proves the SDK's mechanics on simulators with
a stand-in Connector and a custom-scheme return. This test checks what the
fixtures can't:

- the real Connector, Finicity widget and sandbox institution
- consent in the real system browser (Safari or Chrome)
- the OS returning to the app through a verified HTTPS Universal Link or App
  Link
- completion driven by the backend, from Finicity's webhooks

> **Status: not yet run on a device.** Everything below the app-link preflight
> is unverified; see [Unverified steps](#unverified-steps).

## What passes

It follows the `quiltt/quiltt` system spec
`platform/spec/system/connector/connect/finicity_spec.rb` ("connects using
OAuth"). That spec uses a fresh profile and session, the **Finbank OAuth**
institution (Finicity sandbox `api_id` `102176`) and the `profile_02` test
profile, and checks the Connector exits successfully. Here each run must show:

1. **A fresh synthetic profile.** `sandbox-session.mjs mint` creates a new, empty
   profile and session in the sandbox environment, and refuses any other
   environment.
2. **Consent in the real system browser.** Tapping **Next** in Finicity's widget
   makes the Inline Connector call `window.open`. The platform hands the bank's
   sign-in page to Safari or Chrome, not to an in-app view.
3. **A natural, verified HTTPS return.** After **Allow**, Finicity redirects to
   the Quiltt callback, which redirects to the HTTPS `appLauncherUrl`, and the
   OS opens the app. Nothing opens the link for it. Three things fail the test:
   an "Open in app" prompt, the link loading as a web page, or a custom scheme.
4. **The same Inline Connector, `onExitSuccess` once.** On return the smoke
   panel must show the same mount ID as before the handoff and
   `onLoad count: 1`, so the page and Connector frame didn't reload. It must
   also show `onExitSuccess count: 1`, with no aborts or errors.
5. **Backend ownership.** `sandbox-session.mjs verify` asks the API, as the
   session's profile, which Connections it owns. It must own exactly one: an
   OAuth Finicity Connection. That Connection and profile must match the
   `connectionId` and `profileId` the app received in `onExitSuccess`.

Three things are ruled out:

- **Callback injection:** nothing calls `handleOAuthCallback`, posts
  `OAuthCallback`, or opens the return link with `adb`, `simctl` or `xcrun
  devicectl`.
- **A custom-scheme fallback:** the app registers no custom scheme for the
  return. `prepare-native.mjs --app-link` and the scripts reject non-HTTPS
  links.
- **Production or customer data:** the session is minted only in the
  environment named by `QUILTT_SANDBOX_ENVIRONMENT_ID`, against Finicity's
  sandbox institution and its public test profile.

## Prerequisites

### Quiltt (deployed sandbox environment)

The Capacitor SDK always loads the Connector from
`https://<connectorId>.quiltt.app`, so this test runs against a sandbox
("test" mode) environment on that deployment, with `auth.quiltt.io` and
`api.quiltt.io`.

- A sandbox environment, with its ID in `QUILTT_SANDBOX_ENVIRONMENT_ID` and its
  API secret in `QUILTT_SANDBOX_API_SECRET`. Keep the secret in a secret
  manager or an unexported shell variable. It is never written to disk, passed
  to the build, or printed.
- A Connector in that environment, `QUILTT_SANDBOX_CONNECTOR_ID`, configured
  like the Rails spec's:
  - Finicity enabled, with the Account Balances and Transactions product
  - authentication off, since the app supplies the session
  - mock off
  - no exit redirect
- **Finbank OAuth** has to appear in that Connector's institution search, and
  Finicity's webhooks have to reach the deployment. The Rails spec creates the
  institution record and replays webhooks itself; a deployed environment has to
  get both from Finicity.

### App link domain

The `appLauncherUrl` is an HTTPS URL on a domain you control,
`QUILTT_SANDBOX_APP_LINK` (for example `https://links.example.com/quiltt/callback`).
That domain must serve, directly with no redirects:

- `/.well-known/apple-app-site-association`, listing
  `<TEAM_ID>.dev.quiltt.examples.capacitorreact` (and `…capacitorvue`) for the
  callback path
- `/.well-known/assetlinks.json`, with a `delegate_permission/common.handle_all_urls`
  statement for each app's package name and its signing certificate's SHA-256
  fingerprint

It should also serve a plain page at the callback path saying the app didn't
open. If verification fails, that page shows up in the browser instead of the
app, and the run fails visibly.

### Devices and signing

- **iOS:** a physical iPhone and an Apple Developer team. The app's bundle ID
  needs to be registered with the Associated Domains capability, and the device
  needs a development provisioning profile.
- **Android:** a physical device with USB debugging on, Chrome as the default
  browser, and a signing key whose fingerprint is in `assetlinks.json`. The
  debug keystore works; get its fingerprint with
  `./gradlew signingReport` in the generated `android/` project.
- [Maestro](https://maestro.dev) on the host, and Node 24 or later.

## Run

From the repository root, with the packages built (`pnpm run build`). Use a new
run directory every time: each run needs a fresh profile.

```bash
RUN=$(mktemp -d)
S=examples/capacitor-e2e/sandbox/scripts

# 0. Preflight the app link (no device needed).
node $S/check-app-links.mjs --app-link "$QUILTT_SANDBOX_APP_LINK" \
  --ios-app-id "$TEAM_ID.dev.quiltt.examples.capacitorreact" \
  --android-package dev.quiltt.examples.capacitorreact --android-sha256 "$SIGNING_SHA256"

# 1. Fresh profile and session. Prints PROFILE_ID; the token stays in $RUN.
node $S/sandbox-session.mjs mint --run-dir "$RUN"

# 2. Native project with the verified app link, then a build with the session.
(cd examples/capacitor-react && pnpm exec cap add ios \
  && node ../capacitor-e2e/scripts/prepare-native.mjs ios --app-link "$QUILTT_SANDBOX_APP_LINK")
node $S/sandbox-session.mjs build --run-dir "$RUN" --app examples/capacitor-react --platform ios
```

3. Sign and install on the device. For iOS, open `ios/App/App.xcworkspace`,
   pick your team, and run on the iPhone. For Android, run
   `pnpm exec cap run android --target <device>`, or install a signed APK.
   Don't launch the app with a URL.
4. Drive the flow. On Android, Maestro can do the browser consent:

   ```bash
   maestro --device <id> test examples/capacitor-e2e/sandbox/maestro/finicity-oauth.yaml \
     -e APP_ID=dev.quiltt.examples.capacitorreact -e CONSENT=auto \
     -e FINICITY_USERNAME=profile_02 -e FINICITY_PASSWORD=profile_02
   ```

   With `CONSENT=manual`, the default, Maestro drives the app and waits up to 15
   minutes while you complete consent in the browser by hand. Use manual on iOS
   if Maestro can't drive Safari on your device. Either way, the flow fails on
   a reload, a duplicate or missing `onExitSuccess`, or any abort or error.
5. Check ownership, then compare it with what the app saw. Don't relaunch the
   app between these:

   ```bash
   node $S/sandbox-session.mjs verify --run-dir "$RUN"   # prints PROFILE_ID and CONNECTION_ID
   maestro --device <id> test examples/capacitor-e2e/sandbox/maestro/assert-ownership.yaml \
     -e APP_ID=dev.quiltt.examples.capacitorreact -e PROFILE_ID=… -e CONNECTION_ID=…
   ```

6. **Always** revoke the session, even after a failure. The token is bundled
   into the build on the device.

   ```bash
   node $S/sandbox-session.mjs revoke --run-dir "$RUN" && rm -rf "$RUN"
   ```

Repeat for Android, and for `capacitor-vue` (`dev.quiltt.examples.capacitorvue`).
Each app × platform run needs its own `$RUN`.

The `profile_02` values are Finicity's published sandbox test profile, not a
secret, but Maestro records `inputText` values in its logs. Never put real
credentials in these flows.

## Unverified steps

None of these has been run on a device yet. Record the outcome when one is.

| Step | Open question |
| --- | --- |
| Signing with Associated Domains | `prepare-native.mjs --app-link` adds `App.entitlements` and sets `CODE_SIGN_ENTITLEMENTS`. Whether Xcode signs it without manual capability changes depends on the team's provisioning. |
| Android App Link verification | Whether the device verifies the domain. Check with `adb shell pm get-app-links dev.quiltt.examples.capacitorreact`; it should show `verified`. |
| Handoff from Finicity's nested frame | The fixture matrix shows a cross-origin frame's `window.open` reaches the system browser. Finicity's widget is a frame inside the Connector frame, and its `onUrl` → Connector `window.open` path hasn't run in a Capacitor WebView. |
| Browser consent selectors | `steps/finbank-consent.yaml` uses the Rails spec's `#usernameId`, `#passwordId` and `#signinFormId`. Chrome exposes HTML ids to Maestro; Safari doesn't, so iOS falls back to field labels, which haven't been seen yet. |
| Redirect into a Universal Link or App Link | After **Allow**, the browser reaches the HTTPS link through redirects (Finicity, then the Quiltt callback). iOS and Chrome only open apps from redirects in some cases, typically when a user gesture started the chain. If either platform loads the link as a page instead, that is a finding for the docs and the Connector, not something to work around here. |
| Institution search in the Connector | `steps/start-oauth.yaml` taps the institution if it's listed and otherwise searches for it; the search field's label is assumed. |
| Maestro on physical iOS | Depends on the Maestro version and device setup. If Maestro can't attach, follow the same steps by hand and read the smoke panel. |

## Companion work in `quiltt/quiltt`

This PR changes nothing in `quiltt/quiltt`. Before the first device run, it
needs:

- **App link hosting.** `Callbacks::WellKnownController#apple_app_site_association`
  is hard-coded to one customer app (`@todo Make this dynamic per-connector`),
  and no route serves `assetlinks.json`. Either host the smoke apps' files on a
  separate domain (no Rails change), or make the well-known responses
  per-Connector and add `assetlinks.json`.
- **A provisioned sandbox Connector.** A repeatable way (seed, rake task or
  Dashboard runbook) to create the Finicity-enabled sandbox Connector above. The
  institution search on that deployment needs to find Finbank OAuth.
- **Webhook delivery.** Finicity's sandbox webhooks have to reach the deployed
  environment, because Connections are created from `added` and `done`. The
  Rails spec replays them inline, which a device run can't.
- **Optional: a session teardown.** `ServerSessionsController` has no API-secret
  revoke (`TODO: implement ability for API Secret to revoke a user-session`), so
  `revoke` uses the session's own token. Deleting the synthetic profile after a
  run also needs a server-side path.
