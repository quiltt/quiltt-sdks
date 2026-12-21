'use client'

import { useContext } from 'react'

import { QuilttSettings } from '@/contexts/QuilttSettings'

/**
 * Reads the Quiltt settings from context.
 */
export const useQuilttSettings = () => {
  const settings = useContext(QuilttSettings)

  return settings
}
