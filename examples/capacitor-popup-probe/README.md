# Capacitor Popup Probe

Native probe for the `window.open` handoff that the Inline Connector relies on during bank OAuth.

## Why this exists

The Capacitor Connector components load the Connector with `mode=INLINE`, so the Connector calls
`window.open(url)` for the bank's login step instead of posting a `Navigate` message. Nothing in the
web test suite can show what a native WebView does with that call, because Playwright runs in
Chromium, where the popup is a normal browser window.

This app answers that question on a real iOS Simulator and Android Emulator:

| Verdict | Meaning |
| --- | --- |
| `RESULT: handoff` | The app was backgrounded and the system browser took over — OAuth can proceed |
| `RESULT: blocked` | `window.open` did not open a window and nothing else happened — OAuth is broken in Inline mode |
| `RESULT: navigated` | The WebView loaded the popup target in place, replacing the Connector and losing its session |

It deliberately has **no dependency on `@quiltt/capacitor`**: the probe measures the platform, not the
plugin, so a plugin packaging problem cannot mask the answer.

It only means something in a native shell. A desktop browser popup carries the frame as its referrer,
so it reports `navigated` even though the browser opened a real window.

## How it works

1. `index.html` is served from the bundled Capacitor origin (`capacitor://localhost` on iOS,
   `https://localhost` on Android).
2. It embeds `probe-frame.html` from a second origin — `http://localhost:8973` on iOS,
   `http://10.0.2.2:8973` on Android — so the frame is cross-origin, like the Connector iframe.
3. Tapping **Open popup** inside the frame calls `window.open('./probe-landed.html', '_blank')` from a
   user gesture.
4. The frame reports back. If the app becomes hidden within four seconds, the probe reports
   `handoff`; otherwise it reports `blocked`.
5. If the popup target loads at all, `probe-landed.html` reports the verdict itself: a navigation the
   platform opened in a browser arrives with no referrer (`handoff`), while a WebView that navigated
   in place keeps the frame as its referrer (`navigated`). This is what the test observes when the
   platform hands off, because the system browser is then the foreground app.

The second origin is the build output served on port 8973: `vite preview` for iOS, and Python's
`http.server` for Android so the job log shows every fixture request. CI starts that server before
launching the app; locally you have to do the same.

Because the emulator can only reach that server over plain HTTP while the app runs at
`https://localhost`, `capacitor.config.ts` sets `android.allowMixedContent`. Without it Android
WebView blocks the frame and the probe never shows its button. The setting only affects subresource
loading, not how the WebView handles `window.open`. The page reports `Probe frame loaded` or
`Probe frame did not load` under the verdict, so a fixture problem is distinguishable from a verdict.

## Expected verdicts

| Platform | Expected | Why |
| --- | --- | --- |
| iOS | `handoff` (pinned, not yet passed) | Capacitor's `WebViewDelegationHandler.createWebViewWith` calls `UIApplication.shared.open` for `window.open`. An earlier CI run showed Safari opening the landed page; no run has yet passed the assertion |
| Android | not yet pinned; handoff observed | CI logcat shows the probe app sending `ACTION_VIEW` for the popup URL to Chrome, and Chrome loading `probe-landed.html`. Chrome's first-run and notification prompts covered the verdict, so no run has passed the assertion yet |

The Android job runs with the permissive pattern until its first result is recorded. Pin it in
`.github/workflows/tests-integration-capacitor.yml` once known, so a changed platform behaviour fails
the job instead of silently changing the verdict.

## Xcode requirement

Capacitor 8.4 generates a storyboard-based app, which the iOS 26+ SDK rejects with
`Application failed to launch: UIScene life cycle is required`. The iOS CI job therefore pins Xcode
16.4, like the iOS SDK integration job. Locally, use an Xcode 16 toolchain for the simulator.

## Running locally

```sh
pnpm install
pnpm --filter @quiltt/examples-capacitor-popup-probe build
pnpm --filter @quiltt/examples-capacitor-popup-probe exec vite preview --port 8973

# terminal 2
pnpm --filter @quiltt/examples-capacitor-popup-probe exec cap add ios   # or android, once
pnpm --filter @quiltt/examples-capacitor-popup-probe exec cap run ios   # or android
```

Then run the flow, passing the verdict you expect:

```sh
maestro test examples/capacitor-popup-probe/maestro/popup-probe.yaml \
  -e EXPECTED_VERDICT='RESULT: handoff'
```

`pnpm --filter @quiltt/examples-capacitor-popup-probe typecheck` and `lint` cover the web sources.

## CI

Both platforms run in `.github/workflows/tests-integration-capacitor.yml`:

- `Popup probe (Android)` builds the debug APK, starts the preview server, and runs the Maestro flow
  on an emulator.
- `Popup probe (iOS)` builds for the simulator, boots it, starts the preview server, and runs the
  same flow.

iOS asserts `handoff`. Android asserts only that the platform produced a definite verdict until a
valid run records it; then pin it in the workflow so a regression fails the job. On failure the
Android job runs `scripts/android-diagnostics.sh`, which prints the visible UI text, WebView log lines,
external intent launches, and fixture server requests, and saves the full `logcat` with the Maestro
artifacts.
