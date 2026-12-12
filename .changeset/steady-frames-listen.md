---
"@quiltt/capacitor": patch
---

Keep the Capacitor `QuilttConnector` in step with the session after the Connector loads, in the React and Vue components. A token that arrives or changes later now reaches the Connector, ending the session signs the Connector out, and a new `connectionId` or `institution` applies without reloading it. The session token no longer appears in the iframe URL, and each component ignores messages from other Connector frames on the page
