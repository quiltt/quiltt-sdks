import { createRef } from 'react'

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, render, screen, waitFor } from '@testing-library/react'

const pluginMocks = vi.hoisted(() => ({
  openUrl: vi.fn(),
  addListener: vi.fn(),
  getAppLauncherUrl: vi.fn(),
}))

const sessionMocks = vi.hoisted(() => ({
  session: { token: 'session_token' } as { token: string } | null,
}))

vi.mock('../../src/plugin', () => ({
  QuilttConnector: {
    openUrl: pluginMocks.openUrl,
    addListener: pluginMocks.addListener,
    getAppLauncherUrl: pluginMocks.getAppLauncherUrl,
  },
}))

vi.mock('@quiltt/react', async (importOriginal) => {
  // The component resolves this helper from the package it already depends on,
  // so it has to be the real implementation for the origin assertions below to
  // mean anything.
  const { isTrustedQuilttUrl } = await importOriginal<typeof import('@quiltt/react')>()

  return {
    ConnectorSDKEventType: {
      Load: 'Load',
      ExitSuccess: 'ExitSuccess',
      ExitAbort: 'ExitAbort',
      ExitError: 'ExitError',
    },
    cdnBase: 'https://cdn.quiltt.dev',
    isTrustedQuilttUrl,
    useQuilttSession: () => ({ session: sessionMocks.session }),
  }
})

import type { QuilttConnectorHandle } from '../../src/components/react/QuilttConnector'
import { QuilttConnector } from '../../src/components/react/QuilttConnector'
import {
  COMPLETE_URLS,
  encodeTimes,
  NON_WEB_NAVIGATE_VALUES,
  OAUTH_CALLBACK_PARAMS,
  OAUTH_CALLBACK_URL,
  WEB_URLS,
} from '../fixtures/urls'

afterEach(() => {
  cleanup()
  vi.clearAllMocks()
  vi.unstubAllGlobals()
})

beforeEach(() => {
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => ({
      ok: true,
      status: 200,
    }))
  )
})

const primePluginMocks = () => {
  pluginMocks.addListener.mockResolvedValue({ remove: vi.fn() })
  pluginMocks.getAppLauncherUrl.mockResolvedValue({ url: null })
}

describe('QuilttConnector (capacitor)', () => {
  it('builds the iframe src from connector props, without the session token or options', () => {
    primePluginMocks()

    const { container } = render(
      <QuilttConnector
        connectorId="connector_test"
        connectionId="connection_test"
        institution="institution_test"
        appLauncherUrl="https://app.example.com/quiltt/callback"
      />
    )

    const iframe = container.querySelector('iframe') as HTMLIFrameElement | null
    expect(iframe).toBeTruthy()

    const src = iframe?.getAttribute('src') || ''
    expect(src).toContain('connector_test.quiltt.app')
    // The Connector reads these only from the Options message; the URL would just expose them.
    expect(src).not.toContain('session_token')
    expect(src).not.toContain('connection_test')
    expect(src).not.toContain('institution_test')
    expect(src).toContain('channel_id=')
    expect(src).toContain('app_launcher_url=https%3A%2F%2Fapp.example.com%2Fquiltt%2Fcallback')
    expect(src).toContain('embed_location=')
    expect(src).toContain('mode=INLINE')

    expect(fetch).toHaveBeenCalledWith(
      src,
      expect.objectContaining({
        method: 'GET',
        mode: 'no-cors',
        credentials: 'omit',
      })
    )
  })

  it('normalizes app launcher URLs to avoid double-encoding', () => {
    primePluginMocks()

    const encodedLauncher = encodeURIComponent('https://app.example.com/quiltt/callback')

    const { container } = render(
      <QuilttConnector connectorId="connector_test" appLauncherUrl={encodedLauncher} />
    )

    const iframe = container.querySelector('iframe') as HTMLIFrameElement | null
    expect(iframe).toBeTruthy()

    const src = iframe?.getAttribute('src') || ''
    expect(src).toContain('app_launcher_url=https%3A%2F%2Fapp.example.com%2Fquiltt%2Fcallback')
    expect(src).not.toContain('app_launcher_url=https%253A%252F%252Fapp.example.com')
  })

  // The connector ID is interpolated into the connector host, so a `/` or `?`
  // in it would retarget the iframe — and that URL carries the session token.
  // The backslash case is the subtle one: the URL parser ends the authority
  // there, so the host becomes whatever precedes it.
  const BACKSLASH = String.fromCharCode(92)

  it.each(['evil.com/x', 'evil.com?y=', '../..', `evil.example${BACKSLASH}@`])(
    'refuses a connector ID that does not resolve to a Quiltt host: %s',
    (connectorId) => {
      primePluginMocks()

      const { container } = render(<QuilttConnector connectorId={connectorId} />)

      expect(container.querySelector('iframe')).toBeNull()
      expect(screen.getByText(/Invalid connector ID/)).toBeTruthy()

      // The token must never be sent to the unvalidated host.
      expect(fetch).not.toHaveBeenCalled()

      // A Load from a trusted origin must not make it post options either: with
      // no validated origin to target, there is nowhere to send them.
      act(() => {
        window.dispatchEvent(
          new MessageEvent('message', {
            origin: 'https://connector_test.quiltt.app',
            data: { source: 'quiltt', type: 'Load' },
          })
        )
      })

      expect(container.querySelector('iframe')).toBeNull()
    }
  )

  it('keeps an app launcher URL it cannot decode unchanged', () => {
    primePluginMocks()

    const { container } = render(
      <QuilttConnector connectorId="connector_test" appLauncherUrl="myapp://callback/%ZZ" />
    )

    const iframe = container.querySelector('iframe') as HTMLIFrameElement | null
    expect(iframe).toBeTruthy()
    expect(iframe?.getAttribute('src')).toContain('app_launcher_url=myapp%3A%2F%2Fcallback%2F%25ZZ')
  })

  it('omits the token from the iframe src when there is no session', () => {
    primePluginMocks()
    const savedSession = sessionMocks.session

    try {
      sessionMocks.session = null

      const { container } = render(<QuilttConnector connectorId="connector_test" />)

      const src = container.querySelector('iframe')?.getAttribute('src') || ''
      expect(src).not.toContain('token=')
    } finally {
      sessionMocks.session = savedSession
    }
  })

  it('opens system browser on navigate events from trusted origin', () => {
    primePluginMocks()

    render(<QuilttConnector connectorId="connector_test" />)

    window.dispatchEvent(
      new MessageEvent('message', {
        origin: 'https://connector_test.quiltt.app',
        data: {
          source: 'quiltt',
          type: 'Navigate',
          url: 'https://bank.example.com',
        },
      })
    )

    expect(pluginMocks.openUrl).toHaveBeenCalledWith({ url: 'https://bank.example.com' })

    window.dispatchEvent(
      new MessageEvent('message', {
        origin: 'https://evil.example.com',
        data: {
          source: 'quiltt',
          type: 'Navigate',
          url: 'https://evil.example.com',
        },
      })
    )

    expect(pluginMocks.openUrl).toHaveBeenCalledTimes(1)
  })

  it('only opens navigate events that target a web URL', () => {
    primePluginMocks()

    render(<QuilttConnector connectorId="connector_test" />)

    window.dispatchEvent(
      new MessageEvent('message', {
        origin: 'https://connector_test.quiltt.app',
        data: {
          source: 'quiltt',
          type: 'Navigate',
          url: 'http://localhost:8973/bank.html',
        },
      })
    )

    expect(pluginMocks.openUrl).toHaveBeenCalledWith({ url: 'http://localhost:8973/bank.html' })

    for (const url of ['sms:+15551234567', 'tel:+15551234567', 'quiltt-app://open', 'not a url']) {
      window.dispatchEvent(
        new MessageEvent('message', {
          origin: 'https://connector_test.quiltt.app',
          data: { source: 'quiltt', type: 'Navigate', url },
        })
      )
    }

    expect(pluginMocks.openUrl).toHaveBeenCalledTimes(1)
  })

  it.each([
    [
      'errorCode feature_not_enabled',
      { errorCode: 'feature_not_enabled' },
      'feature_not_enabled',
      'The requested institution requires a feature that is not enabled.',
    ],
    [
      'errorCode institution_unresolvable',
      { errorCode: 'institution_unresolvable' },
      'institution_unresolvable',
      'The requested institution could not be found.',
    ],
    [
      'an unknown errorCode',
      { errorCode: 'future_code' },
      'future_code',
      'The Connector could not open the requested institution.',
    ],
    [
      'error object preflight_failed',
      { error: { code: 'preflight_failed' } },
      'preflight_failed',
      'The Connector could not be reached.',
    ],
    [
      'error object asset_load_failed',
      { error: { code: 'asset_load_failed' } },
      'asset_load_failed',
      'A required Connector asset could not be loaded.',
    ],
    [
      'error object webview_failed',
      { error: { code: 'webview_failed' } },
      'webview_failed',
      'The Connector could not be displayed.',
    ],
    [
      'error object startup_timeout',
      { error: { code: 'startup_timeout' } },
      'startup_timeout',
      'The Connector did not finish loading.',
    ],
    [
      'a supplied error message',
      { error: { code: 'startup_timeout', message: 'Timed out' } },
      'startup_timeout',
      'Timed out',
    ],
  ])('surfaces %s from ExitError as metadata.error', (_name, extra, code, message) => {
    primePluginMocks()
    const onExitError = vi.fn()

    render(<QuilttConnector connectorId="connector_test" onExitError={onExitError} />)

    window.dispatchEvent(
      new MessageEvent('message', {
        origin: 'https://connector_test.quiltt.app',
        data: { source: 'quiltt', type: 'ExitError', ...extra },
      })
    )

    expect(onExitError).toHaveBeenCalledWith(
      expect.objectContaining({ error: expect.objectContaining({ code, message }) })
    )
  })

  it('routes connector lifecycle events to callback props with metadata', () => {
    primePluginMocks()

    const onEvent = vi.fn()
    const onLoad = vi.fn()
    const onExit = vi.fn()
    const onExitSuccess = vi.fn()
    const onExitAbort = vi.fn()
    const onExitError = vi.fn()

    render(
      <QuilttConnector
        connectorId="connector_test"
        onEvent={onEvent}
        onLoad={onLoad}
        onExit={onExit}
        onExitSuccess={onExitSuccess}
        onExitAbort={onExitAbort}
        onExitError={onExitError}
      />
    )

    window.dispatchEvent(
      new MessageEvent('message', {
        origin: 'https://sub.connector_test.quiltt.app',
        data: {
          source: 'quiltt',
          type: 'Load',
          profileId: 'profile_123',
          connectionId: 'connection_123',
          connectorSession: 'session_123',
        },
      })
    )

    window.dispatchEvent(
      new MessageEvent('message', {
        origin: 'https://connector_test.quiltt.app',
        data: { source: 'quiltt', type: 'ExitSuccess', connectionId: 'connection_123' },
      })
    )

    window.dispatchEvent(
      new MessageEvent('message', {
        origin: 'https://connector_test.quiltt.app',
        data: { source: 'quiltt', type: 'ExitAbort' },
      })
    )

    window.dispatchEvent(
      new MessageEvent('message', {
        origin: 'https://connector_test.quiltt.app',
        data: { source: 'quiltt', type: 'ExitError' },
      })
    )

    expect(onLoad).toHaveBeenCalledWith({
      connectorId: 'connector_test',
      profileId: 'profile_123',
      connectionId: 'connection_123',
      connectorSession: 'session_123',
    })

    expect(onEvent).toHaveBeenCalledWith('Load', {
      connectorId: 'connector_test',
      profileId: 'profile_123',
      connectionId: 'connection_123',
      connectorSession: 'session_123',
    })
    expect(onEvent).toHaveBeenCalledWith('ExitSuccess', {
      connectorId: 'connector_test',
      connectionId: 'connection_123',
    })
    expect(onEvent).toHaveBeenCalledWith('ExitAbort', { connectorId: 'connector_test' })
    expect(onEvent).toHaveBeenCalledWith('ExitError', { connectorId: 'connector_test' })

    expect(onExit).toHaveBeenCalledWith('ExitSuccess', {
      connectorId: 'connector_test',
      connectionId: 'connection_123',
    })
    expect(onExit).toHaveBeenCalledWith('ExitAbort', { connectorId: 'connector_test' })
    expect(onExit).toHaveBeenCalledWith('ExitError', { connectorId: 'connector_test' })

    expect(onExitSuccess).toHaveBeenCalledWith({
      connectorId: 'connector_test',
      connectionId: 'connection_123',
    })
    expect(onExitAbort).toHaveBeenCalledWith({ connectorId: 'connector_test' })
    expect(onExitError).toHaveBeenCalledWith({ connectorId: 'connector_test' })
  })

  it('ignores messages with untrusted origin or malformed payload', () => {
    primePluginMocks()

    const onEvent = vi.fn()
    render(<QuilttConnector connectorId="connector_test" onEvent={onEvent} />)

    window.dispatchEvent(
      new MessageEvent('message', {
        origin: 'http://connector_test.quiltt.app',
        data: { source: 'quiltt', type: 'Load' },
      })
    )

    window.dispatchEvent(
      new MessageEvent('message', {
        origin: 'https://connector_test.quiltt.app',
        data: { source: 'not-quiltt', type: 'Load' },
      })
    )

    window.dispatchEvent(
      new MessageEvent('message', {
        origin: 'https://connector_test.quiltt.app',
        data: { source: 'quiltt' },
      })
    )

    window.dispatchEvent(
      new MessageEvent('message', {
        origin: 'https://connector_test.quiltt.app',
        data: { source: 'quiltt', type: 'Navigate' },
      })
    )

    window.dispatchEvent(
      new MessageEvent('message', {
        origin: 'https://connector_test.quiltt.app',
        data: { source: 'quiltt', type: 'UnknownEventType' },
      })
    )

    expect(onEvent).not.toHaveBeenCalled()
    expect(pluginMocks.openUrl).not.toHaveBeenCalled()
  })

  it('treats a message with no payload as malformed', () => {
    primePluginMocks()

    const onEvent = vi.fn()
    render(<QuilttConnector connectorId="connector_test" onEvent={onEvent} />)

    window.dispatchEvent(
      new MessageEvent('message', {
        origin: 'https://connector_test.quiltt.app',
        // A MessageBus message always carries an object; anything else is not one.
        data: null,
      })
    )

    expect(onEvent).not.toHaveBeenCalled()
  })

  it('ignores a deep link that carries no url', async () => {
    let deepLinkListener: ((event: { url?: string }) => void) | undefined

    pluginMocks.addListener.mockImplementation((_event, listener) => {
      deepLinkListener = listener
      return Promise.resolve({ remove: vi.fn() })
    })
    pluginMocks.getAppLauncherUrl.mockResolvedValue({ url: null })

    const { container } = render(<QuilttConnector connectorId="connector_test" />)

    await waitFor(() => expect(deepLinkListener).toBeDefined())

    const iframe = container.querySelector('iframe') as HTMLIFrameElement
    const postMessageSpy = vi.fn()
    Object.defineProperty(iframe, 'contentWindow', {
      value: { postMessage: postMessageSpy },
      configurable: true,
    })

    expect(() => deepLinkListener?.({})).not.toThrow()
    expect(postMessageSpy).not.toHaveBeenCalled()
  })

  it('sends OAuth callbacks to the iframe, parses params, and exposes a handle', async () => {
    let deepLinkListener: ((event: { url: string }) => void) | undefined

    pluginMocks.addListener.mockImplementation((_event, listener) => {
      deepLinkListener = listener
      return Promise.resolve({ remove: vi.fn() })
    })

    pluginMocks.getAppLauncherUrl.mockResolvedValue({ url: 'not-a-valid-url' })

    const connectorRef = createRef<QuilttConnectorHandle>()

    const { container } = render(
      <QuilttConnector connectorId="connector_test" ref={connectorRef} />
    )

    const iframe = container.querySelector('iframe') as HTMLIFrameElement
    const postMessageSpy = vi.fn()

    Object.defineProperty(iframe, 'contentWindow', {
      value: { postMessage: postMessageSpy },
      configurable: true,
    })

    deepLinkListener?.({ url: 'https://example.com/oauth?code=abc&state=xyz' })
    expect(postMessageSpy).toHaveBeenCalledWith(
      {
        source: 'quiltt',
        type: 'OAuthCallback',
        data: {
          url: 'https://example.com/oauth?code=abc&state=xyz',
          params: { code: 'abc', state: 'xyz' },
        },
      },
      'https://connector_test.quiltt.app'
    )

    await waitFor(() => {
      expect(postMessageSpy).toHaveBeenCalledWith(
        {
          source: 'quiltt',
          type: 'OAuthCallback',
          data: {
            url: 'not-a-valid-url',
            params: {},
          },
        },
        'https://connector_test.quiltt.app'
      )
    })

    connectorRef.current?.handleOAuthCallback('https://example.com/manual?token=123')
    expect(postMessageSpy).toHaveBeenCalledWith(
      {
        source: 'quiltt',
        type: 'OAuthCallback',
        data: {
          url: 'https://example.com/manual?token=123',
          params: { token: '123' },
        },
      },
      'https://connector_test.quiltt.app'
    )

    const encodedManualCallback = encodeURIComponent('https://example.com/manual?token=789')
    connectorRef.current?.handleOAuthCallback(encodedManualCallback)
    expect(postMessageSpy).toHaveBeenCalledWith(
      {
        source: 'quiltt',
        type: 'OAuthCallback',
        data: {
          url: 'https://example.com/manual?token=789',
          params: { token: '789' },
        },
      },
      'https://connector_test.quiltt.app'
    )
  })

  it('shows a basic error state when preflight cannot reach connector', async () => {
    primePluginMocks()

    vi.stubGlobal(
      'fetch',
      vi.fn(async () => Promise.reject(new Error('network down')))
    )

    render(<QuilttConnector connectorId="connector_test" />)

    await waitFor(() => {
      expect(
        screen.getByText('Unable to reach Quiltt Connector. Check network and connector settings.')
      ).toBeTruthy()
    })
  })

  it('handles OAuth callback when iframe contentWindow is unavailable', () => {
    primePluginMocks()

    const connectorRef = createRef<QuilttConnectorHandle>()
    const { container } = render(
      <QuilttConnector connectorId="connector_test" ref={connectorRef} />
    )

    const iframe = container.querySelector('iframe') as HTMLIFrameElement
    Object.defineProperty(iframe, 'contentWindow', {
      value: null,
      configurable: true,
    })

    expect(() =>
      connectorRef.current?.handleOAuthCallback('https://example.com/callback')
    ).not.toThrow()
  })

  it('removes deepLink listener on unmount', async () => {
    const remove = vi.fn()

    pluginMocks.addListener.mockResolvedValue({ remove })
    pluginMocks.getAppLauncherUrl.mockResolvedValue({ url: null })

    const { unmount } = render(<QuilttConnector connectorId="connector_test" />)
    unmount()

    await waitFor(() => {
      expect(remove).toHaveBeenCalledTimes(1)
    })
  })

  it('includes themeMode in iframe src when provided', () => {
    primePluginMocks()

    const { container } = render(<QuilttConnector connectorId="connector_test" themeMode="dark" />)

    const iframe = container.querySelector('iframe') as HTMLIFrameElement | null
    expect(iframe).toBeTruthy()

    const src = iframe?.getAttribute('src') || ''
    expect(src).toContain('theme_mode=dark')
  })

  it('shows an error when the connector does not load in time', () => {
    primePluginMocks()
    vi.useFakeTimers()

    try {
      render(<QuilttConnector connectorId="connector_test" />)

      act(() => {
        vi.advanceTimersByTime(15000)
      })

      expect(screen.getByText('Connector took too long to load. Please retry.')).toBeTruthy()
    } finally {
      vi.useRealTimers()
    }
  })

  describe('Connector options', () => {
    // Mirrors the Connector's own system specs: token, authenticate, reconnect and
    // the SDK specs that send a token before and after the Connector opens.
    const CONNECTOR_ORIGIN = 'https://connector_test.quiltt.app'

    type Props = { connectionId?: string; institution?: string; themeMode?: 'light' | 'dark' }
    type Values = { token?: string | null; connectionId?: string; institution?: string }

    afterEach(() => {
      sessionMocks.session = { token: 'session_token' }
    })

    const renderConnector = (props: Props = {}) => {
      primePluginMocks()

      const callbacks = {
        onLoad: vi.fn(),
        onExitSuccess: vi.fn(),
        onExitAbort: vi.fn(),
        onExitError: vi.fn(),
      }
      const view = render(
        <QuilttConnector connectorId="connector_test" {...props} {...callbacks} />
      )

      const iframe = view.container.querySelector('iframe') as HTMLIFrameElement
      const postMessage = vi.fn()
      Object.defineProperty(iframe, 'contentWindow', {
        value: { postMessage },
        configurable: true,
      })

      const rerender = (next: Props = props) =>
        view.rerender(<QuilttConnector connectorId="connector_test" {...next} {...callbacks} />)

      return {
        ...callbacks,
        iframe,
        postMessage,
        rerender,
        channelId: new URL(iframe.src).searchParams.get('channel_id'),
      }
    }

    const sendFromConnector = (data: Record<string, unknown>) => {
      act(() => {
        window.dispatchEvent(
          new MessageEvent('message', {
            origin: CONNECTOR_ORIGIN,
            data: { source: 'quiltt', ...data },
          })
        )
      })
    }

    const options = (channelId: string | null, values: Values) => [
      {
        source: 'quiltt',
        type: 'Options',
        channelId,
        token: undefined,
        connectionId: undefined,
        institution: undefined,
        ...values,
      },
      CONNECTOR_ORIGIN,
    ]

    it('gives the iframe a channel ID', () => {
      const { channelId } = renderConnector()

      expect(channelId).toMatch(/\S/)
    })

    it('gives each Connector its own channel ID', () => {
      const first = renderConnector()
      const second = renderConnector()

      expect(first.channelId).not.toBe(second.channelId)
    })

    it('sends nothing before the Connector loads', () => {
      const { postMessage } = renderConnector({ connectionId: 'connection_test' })

      expect(postMessage).not.toHaveBeenCalled()
    })

    it('sends the session token, reconnect ID and institution together once it loads', () => {
      const { postMessage, channelId } = renderConnector({
        connectionId: 'connection_reconnect',
        institution: 'institution_test',
      })

      sendFromConnector({ type: 'Load' })

      expect(postMessage).toHaveBeenCalledExactlyOnceWith(
        ...options(channelId, {
          token: 'session_token',
          connectionId: 'connection_reconnect',
          institution: 'institution_test',
        })
      )
    })

    it('sends the session token and institution when connecting', () => {
      const { postMessage, channelId } = renderConnector({ institution: 'institution_test' })

      sendFromConnector({ type: 'Load' })

      expect(postMessage).toHaveBeenCalledExactlyOnceWith(
        ...options(channelId, { token: 'session_token', institution: 'institution_test' })
      )
    })

    it('leaves the Connector to sign the user in when there is no session', () => {
      sessionMocks.session = null
      const { postMessage, channelId } = renderConnector()

      sendFromConnector({ type: 'Load' })

      // undefined, not null: null would sign out a session the Connector resumed itself.
      expect(postMessage).toHaveBeenCalledExactlyOnceWith(...options(channelId, {}))
      expect(postMessage.mock.calls[0][0].token).toBeUndefined()
    })

    it('sends a token that arrives after the Connector loads', () => {
      sessionMocks.session = null
      const { postMessage, channelId, rerender } = renderConnector()
      sendFromConnector({ type: 'Load' })

      sessionMocks.session = { token: 'late_token' }
      rerender()

      expect(postMessage).toHaveBeenCalledTimes(2)
      expect(postMessage).toHaveBeenLastCalledWith(...options(channelId, { token: 'late_token' }))
    })

    it('sends a rotated token', () => {
      const { postMessage, channelId, rerender } = renderConnector()
      sendFromConnector({ type: 'Load' })

      sessionMocks.session = { token: 'rotated_token' }
      rerender()

      expect(postMessage).toHaveBeenLastCalledWith(
        ...options(channelId, { token: 'rotated_token' })
      )
    })

    it('signs the Connector out when the session ends', () => {
      const { postMessage, channelId, rerender } = renderConnector({
        connectionId: 'connection_reconnect',
      })
      sendFromConnector({ type: 'Load' })

      sessionMocks.session = null
      rerender()

      expect(postMessage).toHaveBeenLastCalledWith(
        ...options(channelId, { token: null, connectionId: 'connection_reconnect' })
      )

      // Staying signed out sends nothing more.
      rerender()
      expect(postMessage).toHaveBeenCalledTimes(2)
    })

    it('keeps a sign-out across a Connector reload', () => {
      const { postMessage, channelId, rerender } = renderConnector()
      sendFromConnector({ type: 'Load' })

      // A new theme reloads the frame; the session ends before it loads again.
      rerender({ themeMode: 'dark' })
      sessionMocks.session = null
      rerender({ themeMode: 'dark' })
      sendFromConnector({ type: 'Load', channelId })

      // The reloaded Connector may resume the old session itself, so it is signed out.
      expect(postMessage).toHaveBeenLastCalledWith(...options(channelId, { token: null }))
    })

    it('does not resend options that have not changed', () => {
      const { postMessage, rerender } = renderConnector({ institution: 'institution_test' })
      sendFromConnector({ type: 'Load' })

      rerender()
      sessionMocks.session = { token: 'session_token' }
      rerender()

      expect(postMessage).toHaveBeenCalledOnce()
    })

    it('sends a new reconnect ID or institution with the current token', () => {
      const { postMessage, channelId, rerender } = renderConnector()
      sendFromConnector({ type: 'Load' })

      rerender({ connectionId: 'connection_next' })
      expect(postMessage).toHaveBeenLastCalledWith(
        ...options(channelId, { token: 'session_token', connectionId: 'connection_next' })
      )

      rerender({ connectionId: 'connection_next', institution: 'institution_next' })
      expect(postMessage).toHaveBeenLastCalledWith(
        ...options(channelId, {
          token: 'session_token',
          connectionId: 'connection_next',
          institution: 'institution_next',
        })
      )
    })

    it('changes options without reloading the Connector', () => {
      const { iframe, rerender } = renderConnector()
      const src = iframe.getAttribute('src')
      sendFromConnector({ type: 'Load' })

      sessionMocks.session = { token: 'rotated_token' }
      rerender({ connectionId: 'connection_next', institution: 'institution_next' })

      expect(iframe.getAttribute('src')).toBe(src)
      expect(fetch).toHaveBeenCalledOnce()
    })

    it('sends the options again when the Connector reloads', () => {
      const { postMessage, channelId } = renderConnector({ connectionId: 'connection_reconnect' })

      sendFromConnector({ type: 'Load' })
      sendFromConnector({ type: 'Load', channelId })

      expect(postMessage).toHaveBeenCalledTimes(2)
      expect(postMessage).toHaveBeenLastCalledWith(
        ...options(channelId, { token: 'session_token', connectionId: 'connection_reconnect' })
      )
    })

    it('ignores messages from another Connector frame', () => {
      const { postMessage, onLoad, onExitSuccess } = renderConnector()

      sendFromConnector({ type: 'Load', channelId: 'another_channel' })
      sendFromConnector({ type: 'ExitSuccess', channelId: 'another_channel' })

      expect(postMessage).not.toHaveBeenCalled()
      expect(onLoad).not.toHaveBeenCalled()
      expect(onExitSuccess).not.toHaveBeenCalled()
    })

    it('accepts messages that carry its own channel ID', () => {
      const { postMessage, onLoad, onExitSuccess, channelId } = renderConnector()

      sendFromConnector({ type: 'Load', channelId })
      sendFromConnector({ type: 'ExitSuccess', channelId, connectionId: 'connection_new' })

      expect(postMessage).toHaveBeenCalledOnce()
      expect(onLoad).toHaveBeenCalledOnce()
      expect(onExitSuccess).toHaveBeenCalledExactlyOnceWith({
        connectorId: 'connector_test',
        connectionId: 'connection_new',
      })
    })

    it.each([
      ['ExitSuccess', 'onExitSuccess'],
      ['ExitAbort', 'onExitAbort'],
      ['ExitError', 'onExitError'],
    ] as const)('forwards the reconnect ID on %s', (type, callback) => {
      const callbacks = renderConnector({ connectionId: 'connection_reconnect' })
      sendFromConnector({ type: 'Load' })

      sendFromConnector({ type, connectionId: 'connection_reconnect' })

      expect(callbacks[callback]).toHaveBeenCalledExactlyOnceWith({
        connectorId: 'connector_test',
        connectionId: 'connection_reconnect',
      })
    })
  })
  describe('URL encoding', () => {
    const dispatchNavigate = (url: unknown) => {
      window.dispatchEvent(
        new MessageEvent('message', {
          origin: 'https://connector_test.quiltt.app',
          data: { source: 'quiltt', type: 'Navigate', url },
        })
      )
    }

    it.each(Object.entries(COMPLETE_URLS))(
      'puts an app launcher URL with %s in the iframe src intact, however it is encoded',
      (_shape, launcher) => {
        for (const layers of [0, 1, 2]) {
          primePluginMocks()

          const { container, unmount } = render(
            <QuilttConnector
              connectorId="connector_test"
              appLauncherUrl={encodeTimes(launcher, layers)}
            />
          )

          const src = new URL(container.querySelector('iframe')?.getAttribute('src') as string)
          expect(src.searchParams.get('app_launcher_url')).toBe(launcher)
          expect(src.searchParams.has('step')).toBe(false)
          unmount()
        }
      }
    )

    it.each(WEB_URLS)(
      'opens a Navigate target with %s unchanged, however it is encoded',
      (_shape, target) => {
        primePluginMocks()
        render(<QuilttConnector connectorId="connector_test" />)

        for (const layers of [0, 1, 2, 3]) dispatchNavigate(encodeTimes(target, layers))

        expect(pluginMocks.openUrl.mock.calls).toEqual([0, 1, 2, 3].map(() => [{ url: target }]))
      }
    )

    it('does not open a Navigate target that is not a string or does not resolve to a web URL', () => {
      primePluginMocks()
      render(<QuilttConnector connectorId="connector_test" />)

      for (const url of [
        ...NON_WEB_NAVIGATE_VALUES,
        42,
        null,
        { url: 'https://bank.example.com' },
      ]) {
        dispatchNavigate(url)
      }

      expect(pluginMocks.openUrl).not.toHaveBeenCalled()
    })

    it('sends an OAuth callback with its escaped parameters intact, however it is encoded', async () => {
      primePluginMocks()
      const connectorRef = createRef<QuilttConnectorHandle>()
      const { container } = render(
        <QuilttConnector connectorId="connector_test" ref={connectorRef} />
      )

      const postMessageSpy = vi.fn()
      Object.defineProperty(
        container.querySelector('iframe') as HTMLIFrameElement,
        'contentWindow',
        {
          value: { postMessage: postMessageSpy },
          configurable: true,
        }
      )

      for (const layers of [0, 1, 2]) {
        connectorRef.current?.handleOAuthCallback(encodeTimes(OAUTH_CALLBACK_URL, layers))
      }

      const callbacks = postMessageSpy.mock.calls.filter(
        ([message]) => message.type === 'OAuthCallback'
      )
      expect(callbacks).toEqual(
        [0, 1, 2].map(() => [
          {
            source: 'quiltt',
            type: 'OAuthCallback',
            data: { url: OAUTH_CALLBACK_URL, params: OAUTH_CALLBACK_PARAMS },
          },
          'https://connector_test.quiltt.app',
        ])
      )
    })
  })
})
