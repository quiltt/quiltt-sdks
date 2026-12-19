'use client'

import { useContext } from 'react'

import { QuilttAuthState } from '@/contexts/QuilttAuthState'

/**
 * Reads the validation state of the token passed to `QuilttAuthProvider`.
 * @internal
 */
export const useQuilttAuthState = () => useContext(QuilttAuthState)
