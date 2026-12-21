import { useState, useSyncExternalStore } from 'react'
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native'

import { QuilttConnector, QuilttProvider, useQuilttSession } from '@quiltt/react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'

import {
  getPendingProviderTokenLabels,
  providerTokenLabel,
  releaseProviderTokenPing,
  subscribeProviderTokenPending,
  TOKEN_A,
} from '@/e2e/providerTokenFetchInterceptor'

const QUILTT_CLIENT_ID = process.env.EXPO_PUBLIC_QUILTT_CLIENT_ID
const CONNECTOR_ID = process.env.EXPO_PUBLIC_CONNECTOR_ID
const APP_LAUNCHER_URL = process.env.EXPO_PUBLIC_APP_LAUNCHER_URL
const INSTITUTION_SEARCH_TERM = process.env.EXPO_PUBLIC_INSTITUTION_SEARCH_TERM
const E2E_ENABLED = process.env.EXPO_PUBLIC_QUILTT_E2E === 'true'

const HarnessStatus = ({ providerToken }: { providerToken?: string }) => {
  const { session } = useQuilttSession()

  return (
    <View>
      <Text testID="provider-token-label">Provider token: {providerTokenLabel(providerToken)}</Text>
      <Text testID="session-token-label">Session token: {providerTokenLabel(session?.token)}</Text>
    </View>
  )
}

export const ConnectorSessionHarness = () => {
  const insets = useSafeAreaInsets()
  const [providerToken, setProviderToken] = useState<string | undefined>(undefined)
  const held = useSyncExternalStore(
    subscribeProviderTokenPending,
    getPendingProviderTokenLabels,
    getPendingProviderTokenLabels
  )

  if (!E2E_ENABLED) {
    return (
      <View style={styles.screen}>
        <Text>Set EXPO_PUBLIC_QUILTT_E2E=true to run the connector session harness.</Text>
      </View>
    )
  }

  return (
    <QuilttProvider clientId={QUILTT_CLIENT_ID} token={providerToken}>
      <View
        style={[styles.screen, { paddingTop: insets.top + 12 }]}
        testID="connector-session-harness"
      >
        <View style={styles.controls}>
          <Text style={styles.title}>Connector session harness</Text>
          <HarnessStatus providerToken={providerToken} />
          <Text testID="held-label">Held: {held}</Text>
          <View style={styles.buttons}>
            <Pressable style={styles.button} onPress={() => setProviderToken(TOKEN_A)}>
              <Text>Start token A</Text>
            </Pressable>
            <Pressable style={styles.button} onPress={() => releaseProviderTokenPing(TOKEN_A)}>
              <Text>Release token A</Text>
            </Pressable>
          </View>
        </View>
        {/* Not `accessible`: that would hide the Connector's WebView from Maestro on iOS. */}
        <View
          accessibilityLabel="quiltt-connector-root"
          testID={Platform.OS === 'ios' ? 'quiltt-connector' : undefined}
          style={styles.connector}
        >
          <QuilttConnector
            connectorId={CONNECTOR_ID!}
            appLauncherUrl={APP_LAUNCHER_URL ?? 'https://example.com/callback'}
            institution={INSTITUTION_SEARCH_TERM}
          />
        </View>
      </View>
    </QuilttProvider>
  )
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    padding: 12,
  },
  controls: {
    gap: 4,
  },
  title: {
    fontSize: 16,
    fontWeight: '600',
  },
  buttons: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 4,
  },
  button: {
    alignItems: 'center',
    backgroundColor: '#e5e7eb',
    borderRadius: 8,
    flex: 1,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  connector: {
    flex: 1,
    flexDirection: 'row',
    marginTop: 8,
  },
})
