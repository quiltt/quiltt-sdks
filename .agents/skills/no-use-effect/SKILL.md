---
name: no-use-effect
description: "Use when writing, editing, reviewing, or refactoring React or React Native components and hooks, or when a change touches useEffect, side effects, data fetching, state sync, or component lifecycle. Enforces a strict no-direct-useEffect rule: derive state during render, move work to event handlers, subscribe with useSyncExternalStore, fetch through a data-fetching library or use(), reset with key, and confine mount-time external sync to useMountEffect. Detects React Compiler and then avoids useMemo and useCallback. Background: https://react.dev/learn/you-might-not-need-an-effect"
---

# No Direct useEffect

Never call `useEffect` directly. Before writing one, name the external system it synchronizes with and say why render, an event handler, or a narrower primitive cannot do the work. If you cannot name the system, there is no effect to write.

| External system — an effect may be correct | Not an external system — no effect |
| --- | --- |
| DOM and browser APIs, media controls, focus, scroll | A value derived from props or state |
| WebSockets, `EventSource`, timers, observers | A user action: submit, save, delete, notify |
| Third-party widgets and imperative libraries | Resetting local state when a prop changed |
| A subscription with a current value, e.g. `navigator.onLine` | Chaining one state update into another |

For the rare case of mount-time external sync, use `useMountEffect` from `@quiltt/react` ([source](../../../packages/react/src/hooks/helpers/useMountEffect.ts)). It wraps `useEffect(effect, [])` with a `biome-ignore` for `useExhaustiveDependencies`, so the mount-only lifetime is explicit and the suppression is justified in one place:

```tsx
import { useMountEffect } from '@quiltt/react'

useMountEffect(() => {
  const subscription = chat.subscribe(userId)
  return () => subscription.unsubscribe()
})
```

An app outside the SDK defines the same four lines once in its own hook file; do not open-code the raw `useEffect` at each call site.

The only place `useEffect` may appear directly is inside reusable custom hooks (like `useMountEffect` itself, or a `useData` hook when no fetching library is available). Components must never import or call `useEffect`.

## React Compiler Projects

Before reaching for manual memoization, check whether the project compiles with React Compiler: `reactCompiler: true` in `next.config.*`, `babel-plugin-react-compiler` in `package.json`, or project rules that ban `useMemo`/`useCallback`.

When the compiler is on:

- Never write `useMemo` or `useCallback`. The compiler memoizes derived values and functions for you.
- Derive expensive values inline (Rule 1) and write callback refs as plain functions.
- Project rules about memoization win over the examples in this skill.

Without the compiler, the `useMemo` and `useCallback` examples below apply as written.

## The 6 Rules

### Rule 1: Derive state, do not sync it

If you can calculate it from existing state/props, compute it inline.

```tsx
// BAD: two render cycles
const [filteredProducts, setFilteredProducts] = useState([]);
useEffect(() => {
  setFilteredProducts(products.filter((p) => p.inStock));
}, [products]);

// GOOD: one render
const filteredProducts = products.filter((p) => p.inStock);
```

For expensive calculations without React Compiler, use `useMemo`:

```tsx
const visibleTodos = useMemo(
  () => getFilteredTodos(todos, filter),
  [todos, filter]
);
```

With React Compiler, keep it inline. The compiler caches it:

```tsx
const visibleTodos = getFilteredTodos(todos, filter);
```

**Smell test:** You're about to write `useEffect(() => setX(f(y)), [y])` or state that only mirrors other state/props.

### Rule 2: Use data-fetching libraries

Effect-based fetching creates race conditions and reinvents caching.

```tsx
// BAD: race condition
useEffect(() => {
  fetchProduct(productId).then(setProduct);
}, [productId]);

// GOOD: library handles cancellation/caching/staleness
const { data: product } = useQuery({
  queryKey: ['product', productId],
  queryFn: () => fetchProduct(productId)
});
```

In React 19+, use the `use()` hook with `<Suspense>` to unwrap promises without `useEffect` or `useState`:

```tsx
// GOOD: use() + Suspense (React 19+)
function UserProfile({ userPromise }: { userPromise: Promise<User> }) {
  const user = use(userPromise);
  return <h1>{user.name}</h1>;
}
```

**Smell test:** Your effect does `fetch()` then `setState()`, or you're reimplementing caching/retries/cancellation.

### Rule 3: Event handlers, not effects

If a user action triggers it, do the work in the handler. Procedural logic (validate → transform → submit) belongs in handlers. Reconstructing procedural flow through ref+effect chains is a sign the logic was event-driven from the start.

```tsx
// BAD: flag-relay through effect
const [liked, setLiked] = useState(false);
useEffect(() => {
  if (liked) { postLike(); setLiked(false); }
}, [liked]);

// GOOD: direct
<button onClick={() => postLike()}>Like</button>
```

For shared logic between handlers, extract a function — not an effect:

```tsx
function buyProduct() {
  addToCart(product);
  showNotification(`Added ${product.name}`);
}
```

**Smell test:** State used as a flag so an effect can do the real action, or "set flag -> effect runs -> reset flag" mechanics.

### Rule 4: useMountEffect for one-time external sync

Only for true mount-time external system setup: DOM integration, third-party widgets, browser API subscriptions. Development builds with `StrictMode` run setup → cleanup → setup, so return cleanup that undoes the setup; without it, setup runs twice and any visible side effect is duplicated.

```tsx
// BAD: guard inside effect
useEffect(() => {
  if (!isLoading) playVideo();
}, [isLoading]);

// GOOD: conditional mounting
function VideoPlayerWrapper({ isLoading }) {
  if (isLoading) return <LoadingScreen />;
  return <VideoPlayer />;
}
function VideoPlayer() {
  useMountEffect(() => playVideo());
}
```

A dependency that never changes — a singleton or a provider value that lives for the app's lifetime — makes an effect a mount effect in disguise:

```tsx
// BAD: the dependency can never change
useEffect(() => {
  connectionManager.on('connected', handleConnect);
  return () => connectionManager.off('connected', handleConnect);
}, [connectionManager]);

// GOOD
useMountEffect(() => {
  connectionManager.on('connected', handleConnect);
  return () => connectionManager.off('connected', handleConnect);
});
```

Keep the effect in a narrowly named hook rather than open-coded in a component. The name is what tells the next reader which external system it owns; see [references/patterns.md](references/patterns.md#encapsulating-imperative-sync).

**Smell test:** Behavior is naturally "setup on mount, cleanup on unmount" with an external system.

### Rule 5: Reset with key, not dependency choreography

If you need "start fresh when ID changes," use React's remount semantics.

```tsx
// BAD: effect resets on ID change
useEffect(() => { loadVideo(videoId); }, [videoId]);

// GOOD: key forces clean remount
<VideoPlayer key={videoId} videoId={videoId} />

function VideoPlayer({ videoId }) {
  useMountEffect(() => { loadVideo(videoId); });
}
```

This also applies to resetting form state, clearing selections, etc. Use `key` on the component instead of an effect that sets state to initial values.

**Smell test:** Effect's only job is to reset local state when an ID/prop changes.

### Rule 6: Never patch a broken effect with a ref

If you need a `useRef` to stop an effect from double-firing, looping, or accessing stale state, the effect itself is the problem. Eliminate the root effect — don't bandage it with a ref.

```tsx
// BAD: ref guard hides the real problem
const hasRun = useRef(false);
useEffect(() => {
  if (hasRun.current) return;
  hasRun.current = true;
  showWelcomeToast(userId);
}, [userId]);

// GOOD: a toast announces a user action — show it where the action happens
function handleInvite(userId) {
  inviteUser(userId);
  showWelcomeToast(userId);
}

// GOOD: true mount-time setup returns cleanup, so StrictMode's remount
// is harmless instead of a duplicate toast
useMountEffect(() => {
  const subscription = chat.subscribe(userId);
  return () => subscription.unsubscribe();
});
```

```tsx
// BAD: ref to capture latest callback, dodging the dependency array
const onMessageRef = useRef(onMessage);
onMessageRef.current = onMessage;
useEffect(() => {
  const conn = createConnection(roomId);
  conn.on('message', (msg) => onMessageRef.current(msg));
  return () => conn.disconnect();
}, [roomId]);

// GOOD: useEffectEvent (React 19.2+) captures latest values automatically
const onMsg = useEffectEvent((msg) => {
  onMessage(msg);
});
useEffect(() => {
  const conn = createConnection(roomId);
  conn.on('message', onMsg);
  return () => conn.disconnect();
}, [roomId]);
```

The React docs explicitly warn: *"The right question isn't 'how to run an Effect once', but 'how to fix my Effect so that it works after remounting'."*

**Smell test:** You're adding `hasRun.current`, `isMounted.current`, or a ref whose sole purpose is controlling when/if an effect runs. Or you're storing a callback in a ref to avoid listing it as a dependency.

## Additional Patterns

Each has a worked example in [references/patterns.md](references/patterns.md):

| Situation | Pattern |
| --- | --- |
| A parent must learn about a local change | Update both in the handler, or lift the state up |
| An effect needs the latest prop without re-running | `useEffectEvent` (React 19.2+); before that, a ref inside a custom hook |
| A DOM node needs setup, focus, or measurement | Callback ref |
| A measurement must land before paint | `useIsomorphicLayoutEffect` |
| The value lives outside React | `useSyncExternalStore` with a cached `getSnapshot` and a `getServerSnapshot` |
| One-time app setup | Module scope, not an effect |
| Effects trigger each other | Derive inline, batch the updates in the handler |

## Component Structure

Order the body so effect-shaped state has nowhere to hide:

```tsx
export function Feature({ featureId }: { featureId: string }) {
  const { data, isLoading } = useQueryFeature(featureId) // hooks
  const [isOpen, setIsOpen] = useState(false) // local state
  const displayName = user?.name ?? 'Unknown' // computed during render
  const handleToggle = () => setIsOpen((open) => !open) // handlers

  if (isLoading) return <Loading /> // early return
  return <Panel title={displayName} onToggle={handleToggle} />
}
```

## Decision Checklist

Before writing any effect, answer these questions:

1. **Can I compute it during render?** -> Derive it inline (`useMemo` only for expensive work, and only without React Compiler)
2. **Is it triggered by a user action?** -> Event handler
3. **Am I fetching data?** -> Data-fetching library (React Query, SWR, etc.) or `use()` + Suspense in React 19+
4. **Am I subscribing to an external store?** -> `useSyncExternalStore`
5. **Do I need to reset state when a prop changes?** -> `key` prop
6. **Is it true mount-time external system sync?** -> `useMountEffect`
7. **Am I using refs to control when/if an effect runs?** -> Remove the refs; move the logic to an event handler or derive it during render
8. **Do I need a DOM side effect when a node mounts?** -> Callback ref (a plain function with React Compiler)

If none of the above apply and you still think you need `useEffect`, see [references/patterns.md](references/patterns.md) for detailed examples.

## Reviewing an Effect

Accept a new or surviving effect only when all of these hold:

- It names a real external system.
- Setup and cleanup are symmetric, so the `StrictMode` remount is harmless.
- The dependency list is honest, and any `biome-ignore` states a reason.
- Data loading does not bypass an existing query abstraction.
- The enclosing hook or component name says what it synchronizes with.

## Failure Modes

- **useMountEffect failures** are immediate and local: `StrictMode` runs setup → cleanup → setup, so missing cleanup shows up on the first dev render as a duplicate subscription, request, or toast
- **Direct useEffect failures** degrade gradually as flaky behavior, perf issues, or loops before a hard crash

Choose the bug that's easy to find.
