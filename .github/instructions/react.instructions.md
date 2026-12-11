---
description: 'React and React Native component conventions: no direct useEffect, derived state over synced state, and when manual memoization is allowed.'
applyTo: 'packages/react/**, packages/react-native/**, packages/capacitor/src/components/react/**, examples/react-nextjs/**, examples/react-native-expo/**, examples/capacitor-react/**'
paths:
  - 'packages/react/**'
  - 'packages/react-native/**'
  - 'packages/capacitor/src/components/react/**'
  - 'examples/react-nextjs/**'
  - 'examples/react-native-expo/**'
  - 'examples/capacitor-react/**'
---

# React

## Effects

- Never call `useEffect` directly in a component. Use derived state, an event handler, `useSyncExternalStore`, Apollo Client, a `key` reset, or `useMountEffect` instead.
- A reusable custom hook may own an effect when the hook is the boundary; `useEventListener`, `useScript`, and `useSession` already do.
- `QuilttConnector` in `packages/react-native` and `packages/capacitor` drives the connector lifecycle and keeps its effects. Move one into a hook only when the task touches that lifecycle.
- Read [`.agents/skills/no-use-effect/SKILL.md`](../../.agents/skills/no-use-effect/SKILL.md) before restructuring an effect. It carries the decision checklist, the worked examples, and the `useMountEffect` implementation, and its guidance wins over this summary.

## Memoization

- React Compiler is not enabled, so `useMemo` and `useCallback` stay available for expensive work and stable identities. Do not add either to compensate for an effect — remove the effect instead.
