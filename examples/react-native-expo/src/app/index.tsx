// Must load before `@quiltt/react-native`: the REST helper captures `fetch` when it is evaluated.
import '@/e2e/providerTokenFetchInterceptor'

import { useEffect, useRef, useState } from 'react'
import { Linking, Platform, StyleSheet } from 'react-native'

import type { ConnectorSDKCallbackMetadata, QuilttConnectorHandle } from '@quiltt/react-native'
import { QuilttConnector } from '@quiltt/react-native'

import { ThemedText } from '@/components/ThemedText'
import { ThemedView } from '@/components/ThemedView'

const CONNECTOR_ID = process.env.EXPO_PUBLIC_CONNECTOR_ID
const APP_LAUNCHER_URL = process.env.EXPO_PUBLIC_APP_LAUNCHER_URL
const INSTITUTION_SEARCH_TERM = process.env.EXPO_PUBLIC_INSTITUTION_SEARCH_TERM

export default function ConnectorScreen() {
  const connectorRef = useRef<QuilttConnectorHandle>(null)
  const [events, setEvents] = useState<string[]>([])

  useEffect(() => {
    const handleUrl = ({ url }: { url: string }) => {
      console.log('Received deep link:', url)

      if (url && connectorRef.current) {
        connectorRef.current.handleOAuthCallback(url)
      }
    }

    const subscription = Linking.addEventListener('url', handleUrl)

    Linking.getInitialURL().then((url) => {
      if (url) {
        handleUrl({ url })
      }
    })

    return () => {
      subscription.remove()
    }
  }, [])

  console.log({ APP_LAUNCHER_URL })

  return (
    <ThemedView style={styles.screen}>
      {/* Not `accessible`: that would hide the Connector's WebView from Maestro on iOS. */}
      <ThemedView
        accessibilityLabel="quiltt-connector-root"
        testID={Platform.OS === 'ios' ? 'quiltt-connector' : undefined}
        style={styles.container}
      >
        <QuilttConnector
          ref={connectorRef}
          connectorId={CONNECTOR_ID!}
          appLauncherUrl={APP_LAUNCHER_URL ?? 'https://example.com/callback'}
          institution={INSTITUTION_SEARCH_TERM}
          testId="quiltt-connector"
          onEvent={(type) => setEvents((current) => [...current, type])}
          onExitSuccess={(metadata: ConnectorSDKCallbackMetadata) => {
            console.log(metadata.connectionId)
          }}
          onExitAbort={() => {}}
          onExitError={(metadata: ConnectorSDKCallbackMetadata) => {
            console.log(metadata.connectorId)
          }}
        />
      </ThemedView>
      <ThemedText testID="connector-events" style={styles.events}>
        Connector events: {events.length > 0 ? events.join(', ') : 'none'}
      </ThemedText>
    </ThemedView>
  )
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    paddingBottom: Platform.OS === 'ios' ? 80 : 0,
  },
  container: {
    flex: 1,
    flexDirection: 'row',
  },
  events: {
    fontSize: 12,
    lineHeight: 16,
    paddingHorizontal: 16,
    paddingVertical: 8,
  },
})
