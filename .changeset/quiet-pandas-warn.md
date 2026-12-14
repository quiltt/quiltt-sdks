---
"@quiltt/react": patch
---

Warn when `QuilttButton` or `QuilttContainer` receives new callback functions after the first render, including when the component is mounted without a `connectionId`. Callbacks that were not defined when the Connector was created are never registered, so the warning names the component and asks the developer to memoize the handlers with `useCallback`
