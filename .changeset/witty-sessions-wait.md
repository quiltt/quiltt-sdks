---
"@quiltt/core": minor
"@quiltt/react": minor
"@quiltt/react-native": minor
---

The React Native `QuilttConnector` waits for the Session token passed to `QuilttProvider` to validate before it loads, so it never starts with a previous session.

- A token that is rejected or cannot be verified shows "Unable to verify your session." and reports `session_unavailable`, a new `ExitError` code. The `ExitError` event fires right away; `onExit` and `onExitError` fire when the end-user presses Exit, as they do for other startup failures.
- When the token changes while the Connector is open, the Connector signs out of the earlier session until the new token validates.
- A session the app sets after that token validates, such as with `importSession` or `authenticateSession`, is handed to the Connector instead of leaving it on the loading screen.
- A session the app sets while that token is still being checked replaces it without reporting `session_unavailable`, and the provider token is checked again if the replacement session ends.
- A token check that another token supersedes while it is in flight no longer writes its session, so the previous account's session cannot take over while the new token validates.
