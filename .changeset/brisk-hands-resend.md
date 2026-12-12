---
"@quiltt/react-native": patch
---

Keep the React Native `QuilttConnector` in step with the session after the Connector loads. A token that arrives or changes later now reaches the Connector, ending the session signs the Connector out, and a new `connectionId` or `institution` applies without reloading it. Values with quotes no longer break the options script
