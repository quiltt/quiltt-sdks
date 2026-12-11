---
"@quiltt/capacitor": patch
---

Fix the Capacitor `QuilttConnector` ignoring `token`, `connectionId`, and `institution` in the React and Vue components. The Connector reads these from an `Options` message, not from the iframe URL, so the components now send all three once it loads, as the other SDKs do: the session authenticates the Connector, Connect starts on the requested institution, and Reconnect starts for the given Connection
