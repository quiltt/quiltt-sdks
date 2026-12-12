---
"@quiltt/react": patch
"@quiltt/vue": patch
---

Sign the Connector out when the app's session ends. `useQuilttConnector` passed `undefined` to `Quiltt.authenticate` after a logout, which leaves an open Connector signed in to the previous session. It now passes `null` once it has handed over a token, including when the Connector script loads again, and still passes `undefined` when the app never had a session, so a sign-in done inside the Connector is kept
