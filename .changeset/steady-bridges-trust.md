---
"@quiltt/react-native": patch
---

Fix the React Native `QuilttConnector` ignoring every Connector event on iOS. Exiting the Connector reaches `onExit` and `onExitAbort` again, a finished connection reaches `onExitSuccess`, and a loaded Connector no longer shows "The Connector did not finish loading" after the startup timeout.
