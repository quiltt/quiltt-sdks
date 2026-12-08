#!/usr/bin/env bash
# Prints what a failed Android native E2E run needs to explain itself: what
# Maestro could see, what the WebView logged, whether the app handed a URL to
# another app (or received one back), and which fixture requests reached the
# host. Also saves the full logcat next to the Maestro artifacts.
set -u

out="$HOME/.maestro/tests"
mkdir -p "$out"
adb logcat -d > "$out/logcat.txt"

echo "::group::Visible UI text"
adb exec-out uiautomator dump /dev/tty | tr '>' '\n' | grep -oE '(text|content-desc)="[^"]+"' | head -n 80
echo "::endgroup::"

echo "::group::WebView and Capacitor log lines"
grep -iE "chromium|Capacitor|Mixed Content|cleartext|ssl|certificate|net_error" "$out/logcat.txt" | grep -v AppsFilter | tail -n 100
echo "::endgroup::"

echo "::group::Activity starts (browser handoff and app-link return)"
grep -E "ActivityTaskManager: START|act=android.intent.action.VIEW" "$out/logcat.txt" | tail -n 30
echo "::endgroup::"

echo "::group::Fixture server requests"
tail -n 60 /tmp/capacitor-e2e-fixtures.log
echo "::endgroup::"
