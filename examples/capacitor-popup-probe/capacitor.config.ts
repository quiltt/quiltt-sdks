import type { CapacitorConfig } from '@capacitor/cli'

const config: CapacitorConfig = {
  appId: 'dev.quiltt.examples.capacitorpopupprobe',
  appName: 'Quiltt Capacitor Popup Probe',
  webDir: 'dist',
  android: {
    // The app runs at `https://localhost`, but the emulator can only reach the
    // fixture server over plain HTTP at `http://10.0.2.2:8973`. Android WebView
    // blocks that frame as mixed content unless this is set, so the probe never
    // renders its button. It only affects subresource loading, not how the
    // WebView handles `window.open`, which is what the probe measures.
    allowMixedContent: true,
  },
}

export default config
