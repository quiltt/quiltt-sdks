/**
 * Inline Connector exit recorder, shared by the Capacitor React and Vue example
 * apps for the provider sandbox smoke test (see ../sandbox/README.md).
 *
 * It renders what the device flow needs to prove the OAuth return reached the
 * same, still-mounted Inline Connector:
 *
 * - a mount ID generated when the page's JavaScript starts. A WebView reload or
 *   a cold app relaunch on return generates a new one.
 * - how many times the Inline Connector fired `onLoad` and `onExitSuccess`.
 *   A reloaded Connector frame fires `onLoad` again; a duplicate exit fires
 *   `onExitSuccess` twice.
 * - the `connectionId` and `profileId` from `onExitSuccess`, which the backend
 *   ownership check compares against the sandbox session's profile.
 *
 * Framework-free on purpose, like the popup probe: each app mounts it into an
 * element it renders and forwards the Inline Connector's callbacks.
 */

type ExitMetadata = { connectionId?: string | null; profileId?: string | null }

export type ExitRecorder = {
  load: () => void
  exitSuccess: (metadata: ExitMetadata) => void
  exitAbort: () => void
  exitError: () => void
  unmount: () => void
}

const randomId = () =>
  typeof crypto?.randomUUID === 'function'
    ? crypto.randomUUID().slice(0, 8)
    : Math.random().toString(36).slice(2, 10)

// Module scope, so it survives component re-renders and remounts but not a
// reload of the page.
const MOUNT_ID = `mount_${randomId()}`

export const mountExitRecorder = (container: HTMLElement): ExitRecorder => {
  const counts = { load: 0, exitSuccess: 0, exitAbort: 0, exitError: 0 }
  let connectionId = 'pending'
  let profileId = 'pending'

  const lines = {
    mount: document.createElement('p'),
    load: document.createElement('p'),
    exitSuccess: document.createElement('p'),
    otherExits: document.createElement('p'),
    connection: document.createElement('p'),
    profile: document.createElement('p'),
  }

  const render = () => {
    lines.mount.textContent = `Smoke mount: ${MOUNT_ID}`
    lines.load.textContent = `Smoke onLoad count: ${counts.load}`
    lines.exitSuccess.textContent = `Smoke onExitSuccess count: ${counts.exitSuccess}`
    lines.otherExits.textContent = `Smoke other exits: abort=${counts.exitAbort} error=${counts.exitError}`
    lines.connection.textContent = `Smoke connection: ${connectionId}`
    lines.profile.textContent = `Smoke profile: ${profileId}`
  }

  render()
  container.replaceChildren(...Object.values(lines))

  return {
    load: () => {
      counts.load += 1
      render()
    },
    exitSuccess: (metadata) => {
      counts.exitSuccess += 1
      connectionId = metadata.connectionId ?? 'missing'
      profileId = metadata.profileId ?? 'missing'
      render()
    },
    exitAbort: () => {
      counts.exitAbort += 1
      render()
    },
    exitError: () => {
      counts.exitError += 1
      render()
    },
    unmount: () => container.replaceChildren(),
  }
}
