import {
  forwardRef,
  useCallback,
  useEffect,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
} from 'react'

import type { ConnectorSDKCallbackMetadata, ConnectorSDKCallbacks } from '@quiltt/react'
import { ConnectorSDKEventType, isTrustedQuilttUrl, useQuilttSession } from '@quiltt/react'

import { QuilttConnector as QuilttConnectorPlugin } from '../../plugin'
import { exitErrorFromMessage, isWebUrl } from '../../utils'

export type QuilttConnectorHandle = {
  /**
   * @deprecated The Connector completes OAuth without it: keep the screen that
   * hosts `QuilttConnector` mounted while the app link opens. This method is
   * retained only for compatibility and may be removed in a future release.
   */
  handleOAuthCallback: (url: string) => void
}

type QuilttConnectorProps = {
  connectorId: string
  connectionId?: string
  institution?: string
  /**
   * The theme mode for the Connector UI.
   * - 'light': Force light theme
   * - 'dark': Force dark theme
   * - 'auto': Follow device/system preference
   *
   * When omitted, the Connector uses the Dashboard default, falling back to 'light'.
   */
  themeMode?: 'light' | 'dark' | 'auto'
  /**
   * The app launcher URL for mobile OAuth flows.
   * This URL should be a Universal Link (iOS) or App Link (Android) that redirects back to your app.
   */
  appLauncherUrl?: string
  style?: React.CSSProperties
  className?: string
} & Omit<ConnectorSDKCallbacks, 'onOpen'> & {
    /**
     * @deprecated Never invoked: this component has no open event, because the
     * Connector is already open once it renders. Use `onLoad` instead. Accepted
     * only for compatibility and will be removed in the next major release.
     */
    onOpen?: ConnectorSDKCallbacks['onOpen']
  }

const decodeIfEncoded = (value: string): string => {
  try {
    const decoded = decodeURIComponent(value)
    return decoded === value ? value : decoded
  } catch {
    return value
  }
}

const normalizeUrlValue = (value: string): string => decodeIfEncoded(value.trim())

/**
 * Shown when `connectorId` does not resolve to a Quiltt host. The ID is
 * interpolated into the connector host, so an unusable one is a configuration
 * error rather than something a retry can fix.
 */
const INVALID_CONNECTOR_ID_MESSAGE = 'Invalid connector ID. Unable to load the Quiltt Connector.'

/**
 * The Connector echoes this ID on every message it sends and rejects an `Options`
 * message that carries a different one, so each component talks only to its own frame.
 */
const createChannelId = (): string =>
  globalThis.crypto?.randomUUID?.() ??
  `${Date.now().toString(36)}${Math.random().toString(36).slice(2)}`

type ConnectorOptions = {
  token: string | null | undefined
  connectionId: string | undefined
  institution: string | undefined
}

const sameOptions = (a: ConnectorOptions, b: ConnectorOptions) =>
  a.token === b.token && a.connectionId === b.connectionId && a.institution === b.institution

/**
 * QuilttConnector component for Capacitor apps
 * Embeds the Quiltt Connector in an iframe and handles OAuth flows via native plugins
 */
export const QuilttConnector = forwardRef<QuilttConnectorHandle, QuilttConnectorProps>(
  (
    {
      connectorId,
      connectionId,
      institution,
      themeMode,
      appLauncherUrl,
      style,
      className,
      onEvent,
      onLoad,
      onExit,
      onExitSuccess,
      onExitAbort,
      onExitError,
    },
    ref
  ) => {
    const iframeRef = useRef<HTMLIFrameElement>(null)
    const { session } = useQuilttSession()
    const [isLoaded, setIsLoaded] = useState(false)
    const [loadError, setLoadError] = useState<string | null>(null)
    const [channelId] = useState(createChannelId)
    // What the Connector currently holds; null until it loads, and again after each reload.
    const sentOptionsRef = useRef<ConnectorOptions | null>(null)
    // Outlives reloads: once handed a token, the Connector may resume that session on its
    // own, so a later reload without a session still has to sign it out.
    const handedTokenRef = useRef(false)

    // Connector origin for secure postMessage targeting.
    //
    // `connectorId` is interpolated into the host, so a `/` or `?` in it would
    // retarget everything built from this — the iframe, the preflight fetch, and
    // the postMessage target that receives the session token. An ID that does not
    // resolve to a Quiltt host is refused rather than loaded.
    const connectorOrigin = useMemo(() => {
      const origin = `https://${connectorId}.quiltt.app`

      return isTrustedQuilttUrl(origin) ? origin : null
    }, [connectorId])

    // Build connector URL
    const connectorUrl = useMemo(() => {
      if (!connectorOrigin) return null

      const url = new URL(connectorOrigin)

      url.searchParams.set('channel_id', channelId)

      if (appLauncherUrl) {
        url.searchParams.set('app_launcher_url', normalizeUrlValue(appLauncherUrl))
      }
      if (themeMode) {
        url.searchParams.set('theme_mode', themeMode)
      }

      if (typeof window !== 'undefined') {
        url.searchParams.set('embed_location', window.location.href)
      }

      // Set mode for inline iframe embedding
      url.searchParams.set('mode', 'INLINE')

      return url.toString()
    }, [connectorOrigin, channelId, themeMode, appLauncherUrl])

    useEffect(() => {
      setIsLoaded(false)
      setLoadError(null)

      const target = connectorUrl

      if (!target) {
        setLoadError(INVALID_CONNECTOR_ID_MESSAGE)
        return
      }

      const abortController = new AbortController()

      const runPreflight = async () => {
        try {
          await fetch(target, {
            method: 'GET',
            mode: 'no-cors',
            credentials: 'omit',
            signal: abortController.signal,
          })
        } catch {
          setLoadError('Unable to reach Quiltt Connector. Check network and connector settings.')
        }
      }

      void runPreflight()

      return () => {
        abortController.abort()
      }
    }, [connectorUrl])

    useEffect(() => {
      if (isLoaded || loadError) {
        return
      }

      const timeoutId = window.setTimeout(() => {
        setLoadError('Connector took too long to load. Please retry.')
      }, 15000)

      return () => {
        window.clearTimeout(timeoutId)
      }
    }, [isLoaded, loadError])

    const postOAuthCallbackToIframe = useCallback(
      (callbackUrl: string) => {
        const targetOrigin = connectorOrigin

        if (!targetOrigin || !iframeRef.current?.contentWindow) {
          return
        }

        const normalizedCallbackUrl = normalizeUrlValue(callbackUrl)

        try {
          const callback = new URL(normalizedCallbackUrl)
          const params: Record<string, string> = {}
          callback.searchParams.forEach((value, key) => {
            params[key] = value
          })

          iframeRef.current.contentWindow.postMessage(
            {
              source: 'quiltt',
              type: 'OAuthCallback',
              data: {
                url: normalizedCallbackUrl,
                params,
              },
            },
            targetOrigin
          )
        } catch {
          iframeRef.current.contentWindow.postMessage(
            {
              source: 'quiltt',
              type: 'OAuthCallback',
              data: {
                url: normalizedCallbackUrl,
                params: {},
              },
            },
            targetOrigin
          )
        }
      },
      [connectorOrigin]
    )

    // The Connector takes token, connectionId and institution only from this
    // message, never from the iframe URL, and replaces all three on every message:
    // a partial payload clears what it omits. A token that goes away is sent as
    // null, which signs the Connector out; undefined leaves its own session alone.
    const postOptionsToIframe = useCallback(() => {
      const targetOrigin = connectorOrigin

      if (!targetOrigin || !iframeRef.current?.contentWindow) {
        return
      }

      const sent = sentOptionsRef.current
      const options: ConnectorOptions = {
        token: session?.token ?? (handedTokenRef.current ? null : undefined),
        connectionId,
        institution,
      }

      if (sent && sameOptions(sent, options)) {
        return
      }

      sentOptionsRef.current = options
      if (options.token) handedTokenRef.current = true
      iframeRef.current.contentWindow.postMessage(
        { source: 'quiltt', type: 'Options', channelId, ...options },
        targetOrigin
      )
    }, [channelId, connectorOrigin, connectionId, institution, session?.token])

    // Handle messages from the iframe
    // The platform MessageBus sends: { source: 'quiltt', type: 'Load'|'ExitSuccess'|..., ...metadata }
    const handleMessage = useCallback(
      (event: MessageEvent) => {
        // Validate origin
        if (!isTrustedQuilttUrl(event.origin)) {
          return
        }

        const data = event.data || {}
        // Validate message is from Quiltt MessageBus
        if (data.source !== 'quiltt' || !data.type) return
        // Another Connector frame on the page shares the window's message channel.
        if (data.channelId && data.channelId !== channelId) return

        const { type, connectionId: msgConnectionId, profileId, connectorSession, url } = data

        // Build metadata from message fields
        const metadata: ConnectorSDKCallbackMetadata = {
          connectorId,
          ...(profileId && { profileId }),
          ...(msgConnectionId && { connectionId: msgConnectionId }),
          ...(connectorSession && { connectorSession }),
        }

        switch (type) {
          case 'Load':
            setIsLoaded(true)
            setLoadError(null)
            // A Connector that has just loaded holds no options, whatever it held before.
            sentOptionsRef.current = null
            postOptionsToIframe()
            onEvent?.(ConnectorSDKEventType.Load, metadata)
            onLoad?.(metadata)
            break

          case 'ExitSuccess':
            onEvent?.(ConnectorSDKEventType.ExitSuccess, metadata)
            onExit?.(ConnectorSDKEventType.ExitSuccess, metadata)
            onExitSuccess?.(metadata)
            break

          case 'ExitAbort':
            onEvent?.(ConnectorSDKEventType.ExitAbort, metadata)
            onExit?.(ConnectorSDKEventType.ExitAbort, metadata)
            onExitAbort?.(metadata)
            break

          case 'ExitError':
            {
              const error = exitErrorFromMessage(data)
              if (error) metadata.error = error
            }
            onEvent?.(ConnectorSDKEventType.ExitError, metadata)
            onExit?.(ConnectorSDKEventType.ExitError, metadata)
            onExitError?.(metadata)
            break

          case 'Navigate':
            // OAuth URL - open in system browser
            if (url && isWebUrl(url)) {
              QuilttConnectorPlugin.openUrl({ url })
            }
            break

          default:
            // console.log(`Unhandled event: ${eventType}`)
            break
        }
      },
      [
        channelId,
        connectorId,
        postOptionsToIframe,
        onEvent,
        onLoad,
        onExit,
        onExitSuccess,
        onExitAbort,
        onExitError,
      ]
    )

    // Keep a loaded Connector in step with the session and props.
    useEffect(() => {
      if (isLoaded) {
        postOptionsToIframe()
      }
    }, [isLoaded, postOptionsToIframe])

    // Set up message listener
    useEffect(() => {
      window.addEventListener('message', handleMessage)
      return () => window.removeEventListener('message', handleMessage)
    }, [handleMessage])

    // Listen for OAuth callbacks via deep links
    useEffect(() => {
      const listener = QuilttConnectorPlugin.addListener('deepLink', (event) => {
        if (event.url) {
          postOAuthCallbackToIframe(event.url)
        }
      })

      // Check if app was opened via the app launcher URL
      QuilttConnectorPlugin.getAppLauncherUrl().then((result) => {
        if (result?.url) {
          postOAuthCallbackToIframe(result.url)
        }
      })

      return () => {
        listener.then((l) => l.remove())
      }
    }, [postOAuthCallbackToIframe])

    // Expose method to handle OAuth callbacks from parent component
    useImperativeHandle(
      ref,
      () => ({
        handleOAuthCallback: (callbackUrl: string) => {
          postOAuthCallbackToIframe(callbackUrl)
        },
      }),
      [postOAuthCallbackToIframe]
    )

    return (
      <div
        className={className}
        style={{
          width: '100%',
          height: '100%',
          position: 'relative',
          ...style,
        }}
      >
        {connectorUrl ? (
          <iframe
            ref={iframeRef}
            src={connectorUrl}
            title="Quiltt Connector"
            allow="publickey-credentials-get *"
            style={{
              border: 'none',
              width: '100%',
              height: '100%',
            }}
            onError={() => {
              setLoadError('Unable to load Quiltt Connector iframe.')
            }}
          />
        ) : null}

        {loadError ? (
          <div
            style={{
              position: 'absolute',
              inset: 0,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              padding: '16px',
              textAlign: 'center',
              backgroundColor: '#fff',
            }}
          >
            {loadError}
          </div>
        ) : null}
      </div>
    )
  }
)

QuilttConnector.displayName = 'QuilttConnector'
