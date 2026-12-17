/**
 * Shared between `@quiltt/react` and `@quiltt/react-native` only. Nothing here is
 * part of the public API, and any of it can change in any release.
 * @internal
 */
export type { QuilttAuthStateContextValue, QuilttAuthStatus } from '@/contexts/QuilttAuthState'
export { useQuilttAuthState } from '@/hooks/useQuilttAuthState'
