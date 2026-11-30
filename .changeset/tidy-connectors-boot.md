---
"@quiltt/core": minor
"@quiltt/react-native": minor
---

Surface Connector startup failures instead of leaving the user on a blank WebView.

`QuilttConnector` now checks the Connector document and the JavaScript assets it declares before mounting, watches the WebView until the `Load` handshake completes, and gives up after `startupTimeoutMs` (20s by default) instead of waiting forever. A startup that fails shows what went wrong and offers "Try again" for a failed asset, or "Exit" otherwise — so an invalid `connectorId` no longer sits on a loading state. `ExitError` reports the reason in `metadata.error` (`code`, `message`, `statusCode`, `url`), and `@quiltt/core` exports `ConnectorSDKCallbackError` and `ConnectorSDKStartupErrorCode` so an app can branch on `preflight_failed`, `asset_load_failed`, `webview_failed`, and `startup_timeout`. A timeout keeps the WebView mounted, so a slow start that completes late still opens the Connector.
