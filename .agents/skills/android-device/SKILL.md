---
name: android-device
description: Drives an Android emulator or physical device for this repo — boot an AVD, install and launch an SDK or example app, inspect the UI, tap and type, capture screenshots, and read logs. Use when the task is "Run on Android", "On a real phone", "Android Emulator", or asks to boot or manage an AVD, install or relaunch an app on a device, take an Android screenshot, click through the Android UI, grant a runtime permission, open a deep link on a device, or debug on-device behavior. Prefers the Google `android` CLI and falls back to `adb` for what it does not cover.
---

# Android Device

Get the app running on a named device, then prove one specific behavior there. Prefer structured UI data over pixels, and name the device on every command.

## Pick the target

`adb devices` is authoritative for serials. `android emulator list --long` adds AVD name, API level, and status.

- **Emulator**: `android emulator create [profile]` makes one when none exists, defaulting to `medium_phone`. `android emulator start <avd>` then blocks until the device accepts adb commands, so no boot polling is needed. Add `--headless` for CI and `--cold` to skip the quick-boot snapshot.
- **Real phone**: a USB device with USB debugging enabled. `android device remote create` reserves a Google-hosted physical device and attaches it to adb like a local one; it bills to a Google Cloud project.
- **More than one device**: pass `--device=<serial>` to every command. Auto-selection with two devices attached picks unpredictably.

If `android` is missing, `brew tap android/tap && brew install android-cli`. Do not run `android init` — see the rules below.

## Run it

When the target is a Gradle project, pass a build reference instead of hunting for an APK. Variant defaults to `debug`:

```bash
cd packages/android
android run :app
```

| What | Where | Note |
| --- | --- | --- |
| Android SDK and demo apps | `packages/android` (`:app`, `:app_jetpack_compose`, `:connector`) | `android run :app` from the package root |
| React Native example | `examples/react-native-expo` | `pnpm run build:android`, then install the APK; Metro also needs `adb reverse tcp:8081 tcp:8081` |
| Capacitor native E2E | `examples/capacitor-e2e` | `scripts/prepare-native.mjs` builds the app; [README](../../../examples/capacitor-e2e/README.md) has the flow invocation |
| Flutter example | `packages/flutter/example` | `flutter run -d <serial>`; the device still comes from this skill |

[docs/testing.md](../../../docs/testing.md) holds the exact per-suite commands; follow it rather than reconstructing them.

`:app` is the Views demo. Its Launch Connector button opens a WebView with a placeholder connector id and an empty token, so a rendered connector shell is the success signal, not a completed session.

## Inspect, then act

Loop until the screen shows what you expect:

1. **`android layout --pretty`** is the default probe. It returns JSON with `text`, `resource-id`, `content-desc`, `bounds`, `center`, `state`, and `interactions`. Output is filtered to elements that have content or are interactive; add `--full` when something is missing, and `--no-idle` only when the UI never settles.
2. **`android screen capture --annotate`** is the fallback for what the accessibility tree cannot see: WebView content, canvas, images, custom-drawn UI. Convert a label with `android screen resolve --screenshot <png> --string "#3"`. Look at the PNG before acting on it.
3. **`android input tap|text|scroll|swipe|key`** acts on element selectors, not coordinates: `text=Submit`, `id=email_input`, `desc=Close`, plus `clickable=`, `scrollable=`, and `enabled=`. Matching more than one element fails by default, which is the safe outcome; `--match=first` is deliberate, not a default.
4. **Re-read the layout** to confirm the result. Text fields need `FOCUSED` in `state` before typing. A `SCROLLABLE` container that seems empty usually hides the element you want.

Done means evidence you inspected, not "the command exited 0". For native UI, assert the target text or element in `layout`. For WebView and drawn surfaces, look at an annotated screenshot and scan logcat for load errors, because `layout` cannot see inside them.

## Hard rules

- **Never run `android init` in this checkout.** It installs Google's bundled `android-cli` skill into every agent skill directory it detects, and it takes no flag to scope or dry-run. `.claude/skills` is a symlink to `.agents/skills`, so that install lands as real repo content and `pnpm check:agents` then fails on the untracked directory. The CLI runs fine without it. In a container with no checkout it does no harm, but it also adds a second Android router beside this one, so run it only if you want Google's skills.
- **Pass `--no-metrics`** in scripts and CI. Telemetry is on by default.
- **Name the device** on every command when more than one is attached.
- **Leave Maestro alone.** Mobile E2E belongs to the flows in `examples/react-native-expo/maestro/` and `examples/capacitor-e2e/maestro/`, under the testing rules. Use this skill for manual and exploratory driving, and for reproducing what a flow saw.
- **Keep artifacts out of the repo.** Screenshots and layout dumps go to a temp directory.
- **No git operations.**

## The gaps live in adb

`android` does not cover logs, permissions, deep links, location, screen recording, or app data. [references/adb-fallbacks.md](references/adb-fallbacks.md) has the commands.

Two repo scripts already encode hard-won emulator preparation, and existing knowledge should be reused rather than rediscovered:

- `examples/capacitor-e2e/scripts/android-emulator-setup.sh` — boot readiness, dialog suppression, keyguard dismissal, Chrome first-run flags, and WebView host resolution to the fixture server.
- `examples/capacitor-e2e/scripts/android-diagnostics.sh` — logcat, visible UI text, WebView errors, and activity starts after a failed run.

## Reference

- [Android CLI command reference](https://developer.android.com/tools/agents/android-cli/commands.md.txt)
- [Android CLI release notes](https://developer.android.com/tools/agents/android-cli/release-notes.md.txt) — flags move; check here when a documented option is rejected.
- [adb](https://developer.android.com/studio/command-line/adb)
