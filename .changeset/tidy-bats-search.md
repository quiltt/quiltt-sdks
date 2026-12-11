---
"@quiltt/core": patch
"@quiltt/react": patch
"@quiltt/react-native": patch
"@quiltt/vue": patch
---

Export `MIN_INSTITUTION_SEARCH_TERM_LENGTH` from `@quiltt/core` as the single source of truth for the institutions search minimum, so the API clients, the React and Vue `useQuilttInstitutions` hooks, and the Connector share one value.

Fix `useQuilttInstitutions` to start searching at that three-character minimum. Two-character terms previously issued a search request, so the API's rejection surfaced through `onError` while the user was still typing. Rejecting a shorter term also resets the stored search term, so retyping the previous term starts a new search instead of leaving `isSearching` stuck.
