---
"@quiltt/vue": patch
---

Deprecate the `open` event on `QuilttContainer`. The inline Connector never emits it; listen for `load` instead. `open` on `QuilttButton` and the `onOpen` option of `useQuilttConnector` are unchanged
