import type { PropsWithChildren } from 'react'
import { Platform, StatusBar, StyleSheet } from 'react-native'

import { SafeAreaView } from 'react-native-safe-area-context'

type AndroidSafeAreaViewProps = PropsWithChildren & {
  testId?: string
}

/** Safe area wrapper with Android status bar padding. */
export const AndroidSafeAreaView = ({ testId, children }: AndroidSafeAreaViewProps) => (
  <SafeAreaView testID={testId} style={styles.AndroidSafeArea}>
    {children}
  </SafeAreaView>
)

const styles = StyleSheet.create({
  AndroidSafeArea: {
    flex: 1,
    backgroundColor: 'transparent',
    paddingTop: Platform.OS === 'android' ? StatusBar.currentHeight : 0,
  },
})
