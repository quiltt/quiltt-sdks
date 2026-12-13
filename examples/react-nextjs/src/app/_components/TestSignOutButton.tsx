'use client'

import { useQuilttSession } from '@quiltt/react'

type TestSignOutButtonProps = {
  onSignOut: () => void
}

// Ends the session, which signs the Connector out as well.
export const TestSignOutButton = ({ onSignOut }: TestSignOutButtonProps) => {
  const { session, forgetSession } = useQuilttSession()

  const signOut = () => {
    // The provider adopts its token again once the session is gone, so stop passing it first.
    onSignOut()
    void forgetSession()
  }

  return (
    <button type="button" className="launcher-button" onClick={signOut} disabled={!session}>
      Sign out
    </button>
  )
}
export default TestSignOutButton
