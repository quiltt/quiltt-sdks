---
"@quiltt/core": patch
---

Fix `ActionCableLink` unsubscribing before the server had finished subscribing, which caused server errors and could leave a GraphQL subscription running after its component unmounted
