---
"@quiltt/react-native": patch
"@quiltt/capacitor": patch
---

Deprecate the `onOpen` prop on the `@quiltt/react-native` and `@quiltt/capacitor` Connector components. Neither component ever invoked it; it is still accepted so existing code keeps compiling, and will be removed in the next major release. Use `onLoad` instead.

Deprecate `handleOAuthCallback` on both Connector handles: OAuth completes without it as long as the hosting screen stays mounted, and the method is retained only for compatibility.
