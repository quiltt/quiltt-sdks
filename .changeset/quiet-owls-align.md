---
"@quiltt/core": patch
"@quiltt/react": patch
"@quiltt/react-native": patch
"@quiltt/vue": patch
"@quiltt/capacitor": patch
"@quiltt/flutter": patch
---

Align Connector documentation with SDK behaviour. The `themeMode` JSDoc now states that an unset value falls back to the Dashboard default and then `light`, rather than claiming `light` is the default.

Correct the OAuth app-link guidance in the React Native, Vue, and Capacitor READMEs: the returning app link needs no forwarding, and the Connector must stay mounted while it opens. Fix the Flutter README examples, which called an undefined `_setConnectionId`, and list the callbacks each mobile SDK actually supports.
