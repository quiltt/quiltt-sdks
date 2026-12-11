#!/usr/bin/env bash
# Runs every Maestro flow against the booted emulator, retrying once before
# failing. The hosted emulator intermittently kills the app under test while
# Play Services settles, or stalls a cold WebView's renderer; neither is the
# SDK's behavior, and a warm second pass clears both. Diagnostics are collected
# only after the retry fails.
set -u

if [ "$#" -ne 2 ]; then
  echo "usage: $0 <app-id> <expected-popup-verdict>" >&2
  exit 2
fi

app_id="$1"
verdict="$2"
script_dir="$(cd "$(dirname "$0")" && pwd)"
flows_dir="$script_dir/../maestro"

run_flows() {
  maestro test "$flows_dir" -e APP_ID="$app_id" -e EXPECTED_POPUP_VERDICT="$verdict"
}

run_flows && exit 0
echo "Native E2E flows failed; retrying once after an emulator flake." >&2
run_flows && exit 0

"$script_dir/android-diagnostics.sh"
exit 1
