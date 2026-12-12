---
"@quiltt/ios": patch
---

Hand session changes to the open iOS Connector. `QuilttConnector.authenticate(token:)` now takes an optional token and updates a Connector that is already loaded, and passing `nil` after a token signs it out, including after the Connector reloads. The options script now posts only to the Connector origin, quotes in values no longer break it, and a repeat `Load` in the same page no longer fails to deliver the options
