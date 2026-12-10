---
"@quiltt/react": patch
"@quiltt/react-native": patch
"@quiltt/vue": patch
---

Fix `useQuilttInstitutions` to start searching at three characters, the minimum the API accepts. Two-character terms previously issued a search request, so the API's rejection surfaced through `onError` while the user was still typing.
