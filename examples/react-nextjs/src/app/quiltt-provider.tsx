'use client'

import type { ReactNode } from 'react'
import { useState } from 'react'

import { QuilttProvider } from '@quiltt/react'

import { TestSignOutButton } from './_components'

type QuilttProviderClientProps = {
  children: ReactNode
}

const quilttClientId = process.env.NEXT_PUBLIC_QUILTT_CLIENT_ID ?? 'test-client-id'
const quilttAuthToken = process.env.NEXT_PUBLIC_QUILTT_AUTH_TOKEN ?? 'test-auth-token'

export const QuilttProviderClient = ({ children }: QuilttProviderClientProps) => {
  const [token, setToken] = useState<string | undefined>(quilttAuthToken)

  return (
    <QuilttProvider clientId={quilttClientId} token={token}>
      <TestSignOutButton onSignOut={() => setToken(undefined)} />
      {children}
    </QuilttProvider>
  )
}
