---
"@quiltt/react": patch
---

Warn when `QuilttButton` or `QuilttContainer` receives new callback functions after the first render, including when the component is mounted without a `connectionId`. The mounted Connector keeps the callbacks it was created with, so the warning names the component and asks the developer to memoize the handlers with `useCallback`
