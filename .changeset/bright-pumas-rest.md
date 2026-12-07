---
"@quiltt/react-native": patch
"@quiltt/capacitor": patch
---

Remove the `onOpen` prop from the `@quiltt/react-native` and `@quiltt/capacitor` Connector components. TypeScript accepted it, but neither SDK ever invoked it.

Deprecate `handleOAuthCallback` on both Connector handles: OAuth completes without it as long as the hosting screen stays mounted, and the method is retained only for compatibility.
