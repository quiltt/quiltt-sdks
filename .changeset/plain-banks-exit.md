---
"@quiltt/core": minor
---

`ConnectorSDKCallbackMetadata` now types `institutionName` and `institutionSearchTerm`, which the Connector already sends on exit events when exit metadata is enabled for the Environment. The browser SDKs already pass them through to callbacks; the React Native and Capacitor SDKs do not report them yet.
