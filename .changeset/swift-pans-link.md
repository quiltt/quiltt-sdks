---
"@quiltt/capacitor": patch
---

Include the native iOS plugin in Capacitor 8 apps that use Swift Package Manager. `@quiltt/capacitor` now ships a `Package.swift` at the package root named `QuilttCapacitor`, which is where and what `cap sync` looks for. Previously the plugin was left out of the app, so opening OAuth in the browser and receiving the app link back failed on iOS. The unusable `QuilttConnector/Package.swift` is removed.
