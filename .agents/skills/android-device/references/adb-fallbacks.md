# adb Fallbacks

The `android` CLI stops short of these operations. `adb` still owns them, and the verbs below are stable.

## Logs

```bash
adb logcat -d > /tmp/logcat.txt          # dump, then grep
adb logcat -d | grep -iE 'chromium|Capacitor'
adb logcat -c                            # clear
adb logcat --pid "$(adb shell pidof <package>)"
```

For WebView and certificate failures, the chromium lines are the ones that matter.

## Runtime permissions

```bash
adb shell pm grant <package> <permission>
adb shell pm revoke <package> <permission>
adb shell pm reset-permissions
```

To grant at install time instead, pass `--install-options=-g` to `android install` or `android run`. That covers install, not a later toggle.

## Deep links

```bash
adb shell am start -a android.intent.action.VIEW -d "<url>" <package>
```

Universal links and custom schemes behave differently: a match failure is usually a missing intent filter or an unverified App Links association, not a bad command.

## Location

Emulator only, and the emulator injects the fix whether or not an app is listening:

```bash
adb emu geo fix <longitude> <latitude>
```

Apps need a test location provider, such as the `gpstest` app, to consume it.

## Screen recording

```bash
adb shell screenrecord --time-limit 180 /sdcard/capture.mp4
adb pull /sdcard/capture.mp4 /tmp/capture.mp4
```

Recording ends on its own at the limit or on Ctrl-C. Killing the process loses the file.

## App data

```bash
adb shell run-as <package> ls files
adb exec-out run-as <package> cat files/<name>
```

`run-as` needs a debuggable build. Release builds expose nothing without root.

## UI dump without the CLI

```bash
adb exec-out uiautomator dump /dev/tty
```

This is what `android layout` reads underneath. It stays useful when the CLI is unavailable or a device rejects the newer transport, and it prints one long line, so split on `>` before filtering.

## Boot readiness without `android emulator start`

```bash
adb wait-for-device
until [ "$(adb shell getprop sys.boot_completed | tr -d '\r')" = "1" ]; do sleep 1; done
until [ "$(adb shell getprop init.svc.bootanim | tr -d '\r')" = "stopped" ]; do sleep 1; done
```

`sys.boot_completed` alone fires before the launcher is usable; waiting on `init.svc.bootanim` as well is what removes the flaky first interaction.

## Wireless debugging

```bash
adb pair <ip>:<port>       # one-time, uses the pair code from the device dialog
adb connect <ip>:<port>
```

## Push notifications

There is no local-injection equivalent to `simctl push`. FCM needs a device token and a server, so local verification goes through an intent extra or a deep link into the notification handler instead.
