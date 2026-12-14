---
"@quiltt/android": patch
---

Hand session changes to the open Android Connector. `QuilttConnector.authenticate` now updates a Connector that is already loaded, and passing `null` signs it out, including a session the user started inside the Connector and after the Connector reloads. Values with quotes no longer break the options script, and a repeat `Load` in the same page no longer fails to deliver the options
