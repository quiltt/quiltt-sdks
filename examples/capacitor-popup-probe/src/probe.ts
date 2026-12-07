import { Capacitor } from '@capacitor/core'

const PROBE_PORT = 8973
const PROBE_SOURCE = 'quiltt-popup-probe'
const VERDICT_GRACE_MS = 4000
const FRAME_LOAD_TIMEOUT_MS = 30000

// The bundled app runs at `capacitor://localhost` (iOS) or `https://localhost`
// (Android), so this origin differs from it and the probe frame is
// cross-origin, like the Connector iframe it stands in for. The emulator reaches
// the host through 10.0.2.2; the simulator shares the host's loopback.
const probeOrigin =
  Capacitor.getPlatform() === 'android'
    ? `http://10.0.2.2:${PROBE_PORT}`
    : `http://localhost:${PROBE_PORT}`

const verdictElement = document.getElementById('probe-verdict') as HTMLParagraphElement
const detailElement = document.getElementById('probe-detail') as HTMLParagraphElement
const frameElement = document.getElementById('probe-frame') as HTMLIFrameElement

frameElement.src = `${probeOrigin}/probe-frame.html`

let settled = false
let frameReady = false

const settle = (verdict: 'blocked' | 'handoff') => {
  if (settled) return
  settled = true
  verdictElement.textContent = `RESULT: ${verdict}`
}

// A handoff backgrounds the app, so visibility flips before the grace period
// below expires. In a desktop browser the opener stays visible and a real popup
// still reports `blocked`; this probe is meant to run in a native shell.
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'hidden') settle('handoff')
})

// Not a verdict: the platform never loaded the frame, so the probe cannot
// answer. Said explicitly so a CI failure points at the fixture setup.
window.setTimeout(() => {
  if (!frameReady) {
    detailElement.textContent = `Probe frame did not load from ${probeOrigin}`
  }
}, FRAME_LOAD_TIMEOUT_MS)

window.addEventListener('message', (event) => {
  const data = event.data
  if (data?.source !== PROBE_SOURCE) return

  if (data.type === 'ready') {
    frameReady = true
    detailElement.textContent = `Probe frame loaded from ${probeOrigin}`
    return
  }

  if (data.type !== 'dispatched') return

  detailElement.textContent = `window.open returned ${data.opened ? 'a window' : 'null'}`

  window.setTimeout(() => settle('blocked'), VERDICT_GRACE_MS)
})
