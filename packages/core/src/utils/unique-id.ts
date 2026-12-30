/**
 * Creates an ID that will not repeat between concurrent callers.
 *
 * @remarks
 * Shared by the SDK packages; not part of the public API. `crypto.randomUUID` is missing on pages
 * served over plain HTTP and in React Native, so those fall back to the time plus a random suffix.
 * Not for secrets.
 *
 * @returns A UUID, or a base-36 string where `crypto.randomUUID` is unavailable.
 * @internal
 */
export const createUniqueId = (): string =>
  globalThis.crypto?.randomUUID?.() ??
  `${Date.now().toString(36)}${Math.random().toString(36).slice(2)}`
