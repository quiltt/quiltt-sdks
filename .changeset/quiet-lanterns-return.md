---
"@quiltt/capacitor": patch
---

Fix the Capacitor `QuilttConnector` ignoring `connectionId` in the React and Vue components. The Connector now starts the Reconnect flow for that Connection and includes its ID on `ExitSuccess`, `ExitAbort`, and `ExitError`
