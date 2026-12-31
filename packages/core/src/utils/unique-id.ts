let fallbackCount = 0

/**
 * Creates an ID that will not repeat between concurrent callers.
 *
 * @remarks
 * Shared by the SDK packages; not part of the public API. `crypto.randomUUID` is missing on pages
 * served over plain HTTP and in React Native, so those fall back to the time, a counter, and a random
 * suffix. The counter keeps fallback IDs distinct within one runtime even when the time and random
 * values repeat.
 * Not for secrets.
 *
 * @returns A UUID, or a base-36 string where `crypto.randomUUID` is unavailable.
 * @internal
 */
export const createUniqueId = (): string =>
  globalThis.crypto?.randomUUID?.() ??
  `${Date.now().toString(36)}-${(fallbackCount++).toString(36)}-${Math.random().toString(36).slice(2)}`
