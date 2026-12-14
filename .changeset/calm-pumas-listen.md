---
"@quiltt/react-native": patch
---

Install `base-64` and `react-native-url-polyfill` automatically instead of requiring them as peer dependencies, and stop pinning `react-native-safe-area-context` as a direct dependency. Apps now only add the packages that contain native code — `react-native-webview` and `react-native-safe-area-context` — so `SafeAreaProvider` resolves to the app's single copy of `react-native-safe-area-context`.
