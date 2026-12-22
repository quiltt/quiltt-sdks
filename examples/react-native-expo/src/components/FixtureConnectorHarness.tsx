import { Platform, StyleSheet, Text, View } from 'react-native'

import { QuilttConnector } from '@quiltt/react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'

const E2E_ENABLED = process.env.EXPO_PUBLIC_QUILTT_E2E === 'true'

// Loads https://fixture.quiltt.app, which CI serves from
// examples/capacitor-e2e/fixtures/connector.html. The launcher URL carries its
// own encoded query, which the SDK must hand to the Connector unchanged.
const FIXTURE_APP_LAUNCHER_URL =
  'myapp://fixture-oauth/callback?next=%2Faccounts%3Ftab%3Dlinked%26sort%3Dnew'

export const FixtureConnectorHarness = () => {
  const insets = useSafeAreaInsets()

  if (!E2E_ENABLED) {
    return (
      <View style={styles.screen}>
        <Text>Set EXPO_PUBLIC_QUILTT_E2E=true to run the fixture Connector harness.</Text>
      </View>
    )
  }

  return (
    <View style={[styles.screen, { paddingTop: insets.top + 12 }]}>
      <Text style={styles.title}>Fixture Connector harness</Text>
      {/* Not `accessible`: that would hide the Connector's WebView from Maestro on iOS. */}
      <View
        accessibilityLabel="quiltt-connector-root"
        testID={Platform.OS === 'ios' ? 'quiltt-connector' : undefined}
        style={styles.connector}
      >
        <QuilttConnector connectorId="fixture" appLauncherUrl={FIXTURE_APP_LAUNCHER_URL} />
      </View>
    </View>
  )
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    padding: 12,
  },
  title: {
    fontSize: 16,
    fontWeight: '600',
  },
  connector: {
    flex: 1,
    flexDirection: 'row',
    marginTop: 8,
  },
})
