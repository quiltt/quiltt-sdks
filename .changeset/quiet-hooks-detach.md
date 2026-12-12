---
"@quiltt/core": patch
"@quiltt/vue": patch
---

Breaking change carried in a patch release, with migration: `@quiltt/core` no longer re-exports Apollo's React hooks.

`useQuery`, `useMutation`, and `useSubscription` are gone from `@quiltt/core`, `@quiltt/core/api`, and `@quiltt/core/api/graphql`. Import them from `@quiltt/react`, which re-exports the same functions from `@apollo/client/react`:

```ts
// before
import { useQuery } from '@quiltt/core'
// after
import { useQuery } from '@quiltt/react'
```

Exporting those hooks forced core to load `@apollo/client/react`, and therefore `react`, at module load. That made `import '@quiltt/core'` fail with `Cannot find package 'react'` in any app without React installed, which left `@quiltt/vue` unusable. The exports were never documented, could not be used outside React, and duplicated what `@quiltt/react` already provides.

The public `Observer` type now uses a plain callback instead of React's `Dispatch`/`SetStateAction`, which keeps React types out of core's type declarations.
