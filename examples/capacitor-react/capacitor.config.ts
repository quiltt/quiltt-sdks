import type { CapacitorConfig } from '@capacitor/cli'

// Native E2E builds (examples/capacitor-e2e) load the popup probe frame from
// the plain-HTTP fixture server at http://10.0.2.2:8973. The Android app runs
// at https://localhost, so its WebView blocks that frame as mixed content
// unless this is set. It only affects subresource loading, not how the WebView
// handles window.open, which is what the probe measures.
const isE2E = process.env.VITE_QUILTT_E2E === 'true'

const config: CapacitorConfig = {
  appId: 'dev.quiltt.examples.capacitorreact',
  appName: 'Quiltt Capacitor React Example',
  webDir: 'dist',
  ...(isE2E && { android: { allowMixedContent: true } }),
}

export default config
