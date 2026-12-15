#!/usr/bin/env bash
# Prints what a failed Android Maestro run needs to explain itself: what Maestro
# could see, what the app and its WebView logged, and which WebView rendered the
# Connector. Saves the full logcat next to Maestro's screenshots for upload.
set -u

out="$HOME/.maestro/tests"
mkdir -p "$out"
adb logcat -d > "$out/logcat.txt"

echo "::group::WebView provider"
adb shell dumpsys webviewupdate | grep -iE "current webview package|valid package" || true
echo "::endgroup::"

echo "::group::Visible UI text"
adb exec-out uiautomator dump /dev/tty | tr '>' '\n' | grep -oE '(text|content-desc)="[^"]+"' | head -n 80
echo "::endgroup::"

echo "::group::App and WebView log lines"
grep -E "ReactNativeJS|chromium|cr_" "$out/logcat.txt" | tail -n 150
echo "::endgroup::"
