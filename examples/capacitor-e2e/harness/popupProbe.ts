/**
 * Popup handoff probe, shared by the Capacitor React and Vue example apps.
 *
 * Answers what a native WebView does with the `window.open` call a cross-origin
 * frame makes in response to a tap, which is how the Inline Connector starts a
 * bank OAuth flow. The frame is served by the fixture server from a second
 * origin; see ../README.md.
 *
 * Framework-free on purpose: each app mounts it into an element it renders, so
 * both apps run the same probe without duplicating it.
 */

export const FIXTURE_HTTP_PORT = 8973

const PROBE_SOURCE = 'quiltt-popup-probe'
const VERDICT_GRACE_MS = 4000
const FRAME_LOAD_TIMEOUT_MS = 30000

/**
 * The plain-HTTP fixture origin as seen from the device. The Android emulator
 * reaches the host through 10.0.2.2; the iOS Simulator shares its loopback.
 */
export const fixtureHttpOrigin = (platform: string) =>
  platform === 'android'
    ? `http://10.0.2.2:${FIXTURE_HTTP_PORT}`
    : `http://localhost:${FIXTURE_HTTP_PORT}`

/**
 * Renders the probe into `container` and returns a cleanup function.
 *
 * @param platform - `Capacitor.getPlatform()`, passed in so this module has no
 * dependencies of its own.
 */
export const mountPopupProbe = (container: HTMLElement, platform: string): (() => void) => {
  const origin = fixtureHttpOrigin(platform)

  const verdictElement = document.createElement('p')
  verdictElement.id = 'probe-verdict'
  verdictElement.textContent = 'RESULT: pending'

  const detailElement = document.createElement('p')
  detailElement.id = 'probe-detail'
  detailElement.textContent = 'Waiting for a tap in the frame'

  const frameElement = document.createElement('iframe')
  frameElement.title = 'popup-probe-frame'
  frameElement.className = 'probe-frame'
  // The bundled app runs at `capacitor://localhost` (iOS) or
  // `https://localhost` (Android), so this frame is cross-origin, like the
  // Connector iframe it stands in for.
  frameElement.src = `${origin}/popup-frame.html`

  container.replaceChildren(verdictElement, detailElement, frameElement)

  let settled = false
  let frameReady = false
  let attemptInFlight = false
  const timers: number[] = []

  const settle = (verdict: 'blocked' | 'handoff') => {
    if (settled) return
    settled = true
    verdictElement.textContent = `RESULT: ${verdict}`
  }

  // A handoff backgrounds the app, so visibility flips before the grace period
  // below expires. Only count that while a popup attempt is in flight: the app
  // also backgrounds for unrelated reasons, such as a browser prompt or a
  // system dialog, and treating those as a verdict would mask a blocked popup.
  // In a desktop browser the opener stays visible and a real popup still
  // reports `blocked`; this probe is meant to run in a native shell.
  const handleVisibilityChange = () => {
    if (document.visibilityState === 'hidden' && attemptInFlight) settle('handoff')
  }

  const handleMessage = (event: MessageEvent) => {
    const data = event.data
    if (data?.source !== PROBE_SOURCE) return

    if (data.type === 'ready') {
      frameReady = true
      detailElement.textContent = `Probe frame loaded from ${origin}`
      return
    }

    if (data.type === 'attempt') {
      attemptInFlight = true
      detailElement.textContent = 'Popup attempt in flight'
      return
    }

    if (data.type !== 'dispatched') return

    detailElement.textContent = `window.open returned ${data.opened ? 'a window' : 'null'}`
    timers.push(window.setTimeout(() => settle('blocked'), VERDICT_GRACE_MS))
  }

  // Not a verdict: the platform never loaded the frame, so the probe cannot
  // answer. Said explicitly so a CI failure points at the fixture setup.
  timers.push(
    window.setTimeout(() => {
      if (!frameReady) {
        detailElement.textContent = `Probe frame did not load from ${origin}`
      }
    }, FRAME_LOAD_TIMEOUT_MS)
  )

  document.addEventListener('visibilitychange', handleVisibilityChange)
  window.addEventListener('message', handleMessage)

  return () => {
    for (const timer of timers) window.clearTimeout(timer)
    document.removeEventListener('visibilitychange', handleVisibilityChange)
    window.removeEventListener('message', handleMessage)
    container.replaceChildren()
  }
}
