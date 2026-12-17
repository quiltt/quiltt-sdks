import { useState, useSyncExternalStore } from 'react'
import { Pressable, StyleSheet, Text, View } from 'react-native'

import { QuilttProvider, useQuilttSession } from '@quiltt/react-native'

import {
  getPendingProviderTokenLabels,
  releaseProviderTokenPing,
  subscribeProviderTokenPending,
  TOKEN_A,
  TOKEN_B,
} from '@/e2e/providerTokenFetchInterceptor'

const QUILTT_CLIENT_ID = process.env.EXPO_PUBLIC_QUILTT_CLIENT_ID
const E2E_ENABLED = process.env.EXPO_PUBLIC_QUILTT_E2E === 'true'

const tokenLabel = (token: string | undefined) =>
  token === TOKEN_A ? 'A' : token === TOKEN_B ? 'B' : token ? 'other' : 'none'

const HarnessStatus = ({ providerToken }: { providerToken?: string }) => {
  const { session } = useQuilttSession()

  return (
    <View>
      <Text testID="provider-token-label">Provider token: {tokenLabel(providerToken)}</Text>
      <Text testID="session-token-label">Session token: {tokenLabel(session?.token)}</Text>
    </View>
  )
}

export const ProviderTokenHarness = () => {
  const [providerToken, setProviderToken] = useState<string | undefined>(undefined)
  const [released, setReleased] = useState<string[]>([])
  const held = useSyncExternalStore(
    subscribeProviderTokenPending,
    getPendingProviderTokenLabels,
    getPendingProviderTokenLabels
  )

  if (!E2E_ENABLED) {
    return (
      <View style={styles.screen}>
        <Text>Set EXPO_PUBLIC_QUILTT_E2E=true to run the provider-token harness.</Text>
      </View>
    )
  }

  // Give the resolved ping enough ticks to reach the session slot before Maestro asserts.
  const release = (label: string, token: string) => {
    releaseProviderTokenPing(token)
    setTimeout(() => setReleased((current) => [...current, label]), 250)
  }

  return (
    <QuilttProvider clientId={QUILTT_CLIENT_ID} token={providerToken}>
      <View style={styles.screen} testID="provider-token-harness">
        <Text style={styles.title}>Provider token validation harness</Text>
        <HarnessStatus providerToken={providerToken} />
        <Text testID="held-label">Held: {held}</Text>
        <Text testID="released-label">
          Released: {released.length > 0 ? released.join(', ') : 'none'}
        </Text>
        <Pressable style={styles.button} onPress={() => setProviderToken(TOKEN_A)}>
          <Text>Start token A</Text>
        </Pressable>
        <Pressable style={styles.button} onPress={() => setProviderToken(TOKEN_B)}>
          <Text>Switch to token B</Text>
        </Pressable>
        <Pressable style={styles.button} onPress={() => release('A', TOKEN_A)}>
          <Text>Release token A</Text>
        </Pressable>
        <Pressable style={styles.button} onPress={() => release('B', TOKEN_B)}>
          <Text>Release token B</Text>
        </Pressable>
      </View>
    </QuilttProvider>
  )
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    gap: 12,
    justifyContent: 'center',
    padding: 24,
  },
  title: {
    fontSize: 20,
    fontWeight: '600',
  },
  button: {
    alignItems: 'center',
    backgroundColor: '#e5e7eb',
    borderRadius: 8,
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
})
