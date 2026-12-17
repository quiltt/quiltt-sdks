---
"@quiltt/core": patch
"@quiltt/react-native": patch
"@quiltt/capacitor": patch
"@quiltt/ios": patch
"@quiltt/android": patch
"@quiltt/flutter": patch
---

Surface why the Connector could not open an institution in `onExitError` metadata on mobile. `metadata.error` now carries `{ code, message }` from the Connector's `errorCode` (`feature_not_enabled`, `institution_unresolvable`), keeps codes it does not know, defers to a startup `reason` when both are present, and maps startup reasons to timeout and load-failure messages. `ConnectorSDKCallbackError.code` in `@quiltt/core` now accepts these codes and any other string, and `getConnectorSDKErrorMessage` maps an error code to its message.
