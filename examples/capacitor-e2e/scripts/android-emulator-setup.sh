#!/usr/bin/env bash
# Prepares a booted Android emulator for the native E2E flows. Run on the host
# after the emulator boots and before the app is installed.
set -u

adb wait-for-device
until [ "$(adb shell getprop sys.boot_completed | tr -d '\r')" = "1" ]; do sleep 1; done
until [ "$(adb shell getprop init.svc.bootanim | tr -d '\r')" = "stopped" ]; do sleep 1; done
echo "Build type: $(adb shell getprop ro.build.type | tr -d '\r')"

# Same settling as the React Native Maestro job: keep system dialogs such as
# background ANRs from covering the app under test.
adb shell settings put global anr_show_background 0 || true
adb shell settings put global show_first_crash_dialog 0 || true
# Suppresses crash and ANR dialogs outright; the flows still dismiss any that
# appear (maestro/common/wait-for.yaml).
adb shell settings put global hide_error_dialogs 1 || true
adb shell svc power stayon true || true
adb shell wm dismiss-keyguard || true

flags="$(mktemp)"

# The popup probe and the OAuth flow both open Chrome, whose first-run screen
# and notification prompt would hide the page under test. Chrome reads this
# file once it is the debug app.
echo '_ --disable-fre --no-default-browser-check --no-first-run' > "$flags"
adb push "$flags" /data/local/tmp/chrome-command-line
adb shell am set-debug-app --persistent com.android.chrome || true
adb shell pm grant com.android.chrome android.permission.POST_NOTIFICATIONS || true

# The SDK loads the Connector from https://<connectorId>.quiltt.app. Resolve
# the fixture Connector's host to the fixture server on the host machine
# (10.0.2.2) inside the app's WebView only. The debug build trusts the fixture
# CA through its network security config (scripts/prepare-native.mjs).
echo '_ --host-resolver-rules="MAP fixture.quiltt.app 10.0.2.2"' > "$flags"
adb push "$flags" /data/local/tmp/webview-command-line
rm -f "$flags"
