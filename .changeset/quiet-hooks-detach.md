---
"@quiltt/core": patch
"@quiltt/vue": patch
---

Stop re-exporting Apollo's React hooks (`useMutation`, `useQuery`, `useSubscription`) from `@quiltt/core`, and replace the React types in the public `Observer` type with a plain callback. `@quiltt/core` no longer touches React at runtime or in its type declarations, so it can be installed and imported in non-React apps — previously `@quiltt/vue` failed with `Cannot find package 'react'`. Import the hooks from `@quiltt/react` (or `@apollo/client/react`) instead.
