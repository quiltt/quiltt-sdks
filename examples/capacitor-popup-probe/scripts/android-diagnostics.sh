#!/usr/bin/env bash
# Prints what the Android popup probe needs to explain a failure: what Maestro
# could see, what the WebView logged, whether Capacitor launched an external
# intent, and which fixture requests reached the host. Also saves the full
# logcat next to the Maestro artifacts.
set -u

out="$HOME/.maestro/tests"
mkdir -p "$out"
adb logcat -d > "$out/logcat.txt"

echo "::group::Visible UI text"
adb exec-out uiautomator dump /dev/tty | tr '>' '\n' | grep -oE '(text|content-desc)="[^"]+"' | head -n 60
echo "::endgroup::"

echo "::group::WebView and Capacitor log lines"
grep -iE "chromium|Capacitor/Console|Mixed Content|cleartext" "$out/logcat.txt" | grep -v AppsFilter | tail -n 80
echo "::endgroup::"

echo "::group::Activity starts (external handoffs)"
grep -E "ActivityTaskManager: START|act=android.intent.action.VIEW" "$out/logcat.txt" | tail -n 20
echo "::endgroup::"

echo "::group::Fixture server requests"
tail -n 40 /tmp/probe-preview.log
echo "::endgroup::"
