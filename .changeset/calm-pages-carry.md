---
"@quiltt/flutter": patch
---

Hand session changes to the open Flutter Connector on iOS and Android. `QuilttConnector.authenticate` now takes a nullable token: a token set before the Connector loads is held for its `Load`, a later one updates the open Connector without dropping the reconnect Connection ID or institution, and `null` signs it out, including a session the user started inside the Connector and after the Connector reloads. The options script now posts only to the Connector origin, and quotes in values no longer break it
