import {
  forwardRef,
  useCallback,
  useEffect,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
} from 'react'
import { Linking, Platform, StyleSheet, View } from 'react-native'

import type {
  ConnectorSDKCallbackError,
  ConnectorSDKCallbackMetadata,
  ConnectorSDKCallbacks,
  ConnectorSDKStartupErrorCode,
} from '@quiltt/react'
import {
  ConnectorSDKEventType,
  getConnectorSDKErrorMessage,
  isTrustedQuilttUrl,
} from '@quiltt/react'
import { URL } from 'react-native-url-polyfill' // https://github.com/facebook/react-native/issues/16434
import { WebView } from 'react-native-webview'
import type {
  ShouldStartLoadRequest,
  WebViewErrorEvent,
  WebViewHttpErrorEvent,
  WebViewMessageEvent,
  WebViewNavigationEvent,
} from 'react-native-webview/lib/WebViewTypes'

import { useProviderSession } from '@/hooks/useProviderSession'
import {
  ErrorReporter,
  getSDKAgent,
  isEncoded,
  normalizeUrlEncoding,
  smartEncodeURIComponent,
} from '@/utils'
import { checkConnectorUrl, type PreFlightCheck } from '@/utils/connectorAssets'
import { version } from '@/version'

import { AndroidSafeAreaView } from './AndroidSafeAreaView'
import { ErrorScreen } from './ErrorScreen'
import { LoadingScreen } from './LoadingScreen'

const DEFAULT_STARTUP_TIMEOUT_MS = 20_000

/**
 * Shown when `connectorId` does not resolve to a Quiltt host. The ID is
 * interpolated into the connector host, so an unusable one is a configuration
 * error rather than something a retry can fix.
 */
const INVALID_CONNECTOR_ID_MESSAGE = 'Invalid connector ID. Unable to load the Quiltt Connector.'

type StartupFailureState = {
  failure: ConnectorSDKCallbackError
  /** Timeouts keep the WebView mounted under the error screen so a late load can recover. */
  overlay: boolean
}

const STARTUP_ERROR_CODES: ConnectorSDKStartupErrorCode[] = [
  'preflight_failed',
  'asset_load_failed',
  'webview_failed',
  'startup_timeout',
]

const isStartupErrorCode = (value: string): value is ConnectorSDKStartupErrorCode =>
  (STARTUP_ERROR_CODES as string[]).includes(value)

/**
 * Runs before the document's own scripts. It reports a failed module graph
 * element (the entry, a static chunk, or a modulepreload dependency) to the
 * native side, but only before the Connector's Load handshake and only for
 * Quiltt assets. It waits out a short grace period so the Connector's own
 * recovery gets the first chance to handle a lazy-chunk failure.
 */
const STARTUP_MONITOR_SCRIPT = `
(function () {
  if (window.__quilttStartupMonitorInstalled) return;
  window.__quilttStartupMonitorInstalled = true;

  var reported = false;
  var GRACE_MS = 2000;

  function trustedAssetUrl(value) {
    try {
      var url = new URL(value, window.location.href);
      if (url.protocol !== 'https:') return null;
      var host = url.hostname;
      var isQuilttHost = /(^|\\.)quiltt\\.(io|dev|app)$/.test(host);
      if (!isQuilttHost) return null;
      var assetPath =
        url.pathname.indexOf('/vite/') !== -1 ||
        url.pathname.indexOf('/vite-dev/') !== -1 ||
        url.pathname.indexOf('/vite-test/') !== -1 ||
        url.pathname.indexOf('/assets/') !== -1;
      if (!assetPath) return null;
      return url.toString();
    } catch (error) {
      return null;
    }
  }

  function report(value, kind) {
    if (reported) return;
    var url = trustedAssetUrl(value);
    if (!url) return;
    reported = true;
    window.setTimeout(function () {
      try {
        window.ReactNativeWebView.postMessage(JSON.stringify({
          source: 'quiltt',
          type: 'startup_error',
          code: 'asset_load_failed',
          kind: kind,
          url: url,
          message: 'A required Connector asset could not be loaded.'
        }));
      } catch (error) {}
    }, GRACE_MS);
  }

  function resourceUrl(target) {
    if (!target || !target.tagName) return null;
    var tag = target.tagName.toLowerCase();
    if (tag === 'script' && target.src) return target.src;
    if (tag === 'link' && target.href) {
      var rels = (target.rel || '').toLowerCase().split(/\\s+/);
      if (rels.indexOf('modulepreload') !== -1) return target.href;
      if (rels.indexOf('preload') !== -1 && (target.as || '').toLowerCase() === 'script') return target.href;
    }
    return null;
  }

  function onResourceError(event) {
    var url = resourceUrl(event.target);
    if (url) report(url, 'resource');
  }

  window.addEventListener('error', onResourceError, true);
  document.addEventListener('error', onResourceError, true);
  window.addEventListener('vite:preloadError', function (event) {
    var payload = event && event.payload;
    if (payload && payload.url) report(payload.url, 'preload');
  }, true);
})();
`

/**
 * Reads the platform's boot marker after a timeout. A page that booted but
 * whose Load handshake was lost is a different failure from a page that never
 * executed, and the difference is worth reporting even though both surface the
 * same timeout UI.
 */
const BOOT_MARKER_CHECK_SCRIPT = `
(function () {
  try {
    var booted = document.documentElement.dataset.quilttBooted === 'true';
    window.ReactNativeWebView.postMessage(JSON.stringify({
      source: 'quiltt',
      type: 'startup_state',
      booted: booted
    }));
  } catch (error) {}
})();
true;
`

const TERMINAL_EVENT_TYPES = new Set(['ExitError', 'ExitAbort', 'ExitSuccess'])

const isTerminalEvent = (eventType: string) => TERMINAL_EVENT_TYPES.has(eventType)

const parseMetadata = (url: URL, connectorId: string): ConnectorSDKCallbackMetadata => {
  const metadata: ConnectorSDKCallbackMetadata = {
    connectorId: url.searchParams.get('connectorId') ?? connectorId,
  }

  const profileId = url.searchParams.get('profileId')
  if (profileId) metadata.profileId = profileId

  const connectionId = url.searchParams.get('connectionId')
  if (connectionId) metadata.connectionId = connectionId

  const connectorSessionId = url.searchParams.get('connectorSession')
  if (connectorSessionId) metadata.connectorSession = { id: connectorSessionId }

  // The Connector page attaches a reason when it synthesizes an ExitError for
  // a startup failure. Older pages do not, so `error` stays absent.
  const reason = url.searchParams.get('reason')
  // `errorCode` is separate from `reason`: it says why the Connector could not
  // open the institution, and unknown codes pass through unchanged. A startup
  // `reason` wins when both are present.
  const errorCode = url.searchParams.get('errorCode')
  if (!reason && errorCode) {
    metadata.error = { code: errorCode, message: getConnectorSDKErrorMessage(errorCode) }
  } else if (reason) {
    const code = isStartupErrorCode(reason) ? reason : 'webview_failed'
    // Any page in the WebView can navigate to a `quilttconnector://` URL, so
    // this parameter is attacker-controlled. Keep it only when it names a real
    // Quiltt asset, the same rule the message bridge applies.
    const errorUrl = url.searchParams.get('url')
    metadata.error = {
      code,
      message: getConnectorSDKErrorMessage(code),
      url: errorUrl && isTrustedQuilttUrl(errorUrl) ? errorUrl : undefined,
    }
  }

  return metadata
}

/**
 * Handle opening OAuth URLs with proper encoding detection and normalization
 */
export const handleOAuthUrl = async (
  oauthUrl: URL | string | null | undefined,
  onFailure?: (error: Error) => void
) => {
  // Throw error if oauthUrl is null or undefined
  if (oauthUrl == null) {
    onFailure?.(new Error('OAuth URL missing'))
    return
  }

  // Convert to string if it's a URL object
  const urlString = oauthUrl.toString()

  // Throw error if the resulting string is empty
  if (!urlString || urlString.trim() === '') {
    onFailure?.(new Error('Empty OAuth URL'))
    return
  }

  // Track whether normalization succeeded (and changed the URL) so the
  // catch block can decide whether a fallback attempt is worthwhile.
  let normalizedUrl = urlString

  try {
    // Normalization can throw on malformed escape sequences (e.g. "%ZZ"), so
    // it must run inside this try to still report failure via onFailure.
    normalizedUrl = normalizeUrlEncoding(urlString)

    // Open the normalized URL directly without a preflight check, since
    // `openURL()` reports success/failure authoritatively.
    await Linking.openURL(normalizedUrl)
  } catch (error) {
    console.error('OAuth URL handling error:', error)

    // Only retry with the original URL if normalization changed it AND it is
    // still a well-formed HTTPS URL. Opening a double-encoded value (e.g.
    // "https%3A%2F%2F…") has no resolvable scheme and is guaranteed to fail.
    if (urlString !== normalizedUrl && /^https:\/\//i.test(urlString)) {
      try {
        console.log('Attempting fallback OAuth opening')
        await Linking.openURL(urlString)
        return // fallback succeeded
      } catch (fallbackError) {
        console.error('Fallback OAuth opening failed:', fallbackError)
      }
    }

    // Both attempts failed — notify via callback
    const err = error instanceof Error ? error : new Error(String(error))
    onFailure?.(err)
  }
}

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
  /**
   * How long to wait for the Connector's `Load` handshake before showing a
   * timeout screen. Defaults to 20000ms. A timeout keeps the WebView mounted,
   * so a late load can still recover.
   */
  startupTimeoutMs?: number
  testId?: string
} & Omit<ConnectorSDKCallbacks, 'onOpen'> & {
    /**
     * @deprecated Never invoked: this component has no open event, because the
     * Connector is already open once it renders. Use `onLoad` instead. Accepted
     * only for compatibility and will be removed in the next major release.
     */
    onOpen?: ConnectorSDKCallbacks['onOpen']
  }

const QuilttConnector = forwardRef<QuilttConnectorHandle, QuilttConnectorProps>(
  (
    {
      connectorId,
      connectionId,
      institution,
      themeMode,
      appLauncherUrl,
      onEvent,
      onLoad,
      onExit,
      onExitSuccess,
      onExitAbort,
      onExitError,
      startupTimeoutMs = DEFAULT_STARTUP_TIMEOUT_MS,
      testId,
    },
    ref
  ) => {
    const webViewRef = useRef<WebView>(null)
    const failureNotifiedRef = useRef(false)
    const exitNotifiedRef = useRef(false)
    const { providerToken, sessionToken, sessionReady, sessionFailure } = useProviderSession({
      connectorId,
      failureNotifiedRef,
      exitNotifiedRef,
      onEvent,
    })
    const [preFlightCheck, setPreFlightCheck] = useState<PreFlightCheck>({ checked: false })
    const [errorReporter, setErrorReporter] = useState<ErrorReporter | null>(null)
    const [sdkAgent, setSDKAgent] = useState<string>('')

    const [startupFailure, setStartupFailure] = useState<StartupFailureState | null>(null)
    const [startupResolved, setStartupResolved] = useState(false)
    const [webViewKey, setWebViewKey] = useState(0)
    const [preflightAttempt, setPreflightAttempt] = useState(0)

    const startupTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
    const handshakeRef = useRef(false)
    const loadedRef = useRef(false)
    // Whether the document on screen is a Connector that has been sent its options, so
    // later changes can go straight to it. Kept apart from `loadedRef`, which a held
    // handshake leaves unset to keep startup failure detection armed.
    const optionsReadyRef = useRef(false)
    // Outlives documents: once handed a token, the Connector may resume that session on
    // its own, so a later document without a session still has to sign it out.
    const handedTokenRef = useRef(false)
    // The bridge reports only the navigation target, so while a navigation is in
    // flight the page on screen may still be the previous (off-origin) one.
    const navigationInFlightRef = useRef(false)
    // Readiness of the previous document, kept while a navigation is in flight so
    // a failed navigation can restore updates to the page still on screen.
    const optionsReadyBeforeNavigationRef = useRef<boolean | null>(null)
    // Whether the in-flight document's trusted Load already made it ready, so the
    // commit that follows keeps that readiness.
    const trustedLoadInFlightRef = useRef(false)
    // A handshake that arrived while the sender could not be confirmed yet.
    const pendingLoadMetadataRef = useRef<ConnectorSDKCallbackMetadata | null>(null)
    // The document the WebView has committed to. The bridge reports only the
    // navigation target, never the document that initiated it, so this is the
    // only way to tell the Connector apart from the third-party pages the
    // WebView also hosts during OAuth.
    const committedDocumentUrlRef = useRef<string | null>(null)

    const effectiveAppLauncherUrl = appLauncherUrl ?? ''

    // Initialize error reporter and SDK Agent
    useEffect(() => {
      let mounted = true
      const init = async () => {
        const sdkAgent = await getSDKAgent(version)
        if (mounted) {
          setSDKAgent(sdkAgent)
          setErrorReporter(new ErrorReporter(sdkAgent))
        }
      }
      init()

      return () => {
        mounted = false
      }
    }, [])

    // Script to disable scrolling on header
    const disableHeaderScrollScript = `
    (function() {
      const header = document.querySelector('header');
      if (header) {
        header.style.position = 'fixed';
        header.style.top = '0';
        header.style.left = '0';
        header.style.right = '0';
        header.style.zIndex = '1000';
      }
    })();
  `

    // Ensure effectiveAppLauncherUrl is encoded properly - only once
    const safeAppLauncherUrl = useMemo(() => {
      return smartEncodeURIComponent(effectiveAppLauncherUrl)
    }, [effectiveAppLauncherUrl])

    const hasConfiguredAppLauncherUrl = useMemo(() => {
      return effectiveAppLauncherUrl.trim().length > 0
    }, [effectiveAppLauncherUrl])

    // Connector origin for the WebView.
    //
    // `connectorId` is interpolated into the host, so a `/` or `?` in it would
    // point the WebView — and the session token in its query string — somewhere
    // else. An ID that does not resolve to a Quiltt host is refused.
    const connectorOrigin = useMemo(() => {
      const origin = `https://${connectorId}.quiltt.app`

      return isTrustedQuilttUrl(origin) ? origin : null
    }, [connectorId])

    // Native messages carry the URL (Android: the source origin) of the frame
    // that posted them. Only the Connector document may drive startup: the
    // WebView also hosts third-party pages during OAuth, and any of them can
    // reach the message bridge.
    const isConnectorDocumentUrl = useCallback(
      (messageUrl: string | undefined) => {
        if (!messageUrl || !connectorOrigin) return false

        try {
          return new URL(messageUrl).origin === connectorOrigin
        } catch {
          return false
        }
      },
      [connectorOrigin]
    )

    // The `quilttconnector://` scheme is a plain navigation, so any page the
    // WebView displays can fire one. Only the Connector document may drive the
    // bridge; otherwise an OAuth page could forge an exit and, with `reason`,
    // fake an `asset_load_failed` result.
    const isTrustedEventSender = useCallback(
      (request: ShouldStartLoadRequest) => {
        if (!connectorOrigin) return false

        // A subframe navigating itself has no business driving the Connector.
        // react-native-webview reports only the target frame, not the frame
        // that initiated the navigation, so a frame inside the Connector that
        // navigates the top frame is indistinguishable from the Connector.
        if (request.isTopFrame === false) return false

        const isConnector = (senderUrl: string | null | undefined) => {
          if (!senderUrl) return false

          try {
            return new URL(senderUrl).origin === connectorOrigin
          } catch {
            return false
          }
        }

        // iOS's `mainDocumentURL` is no sender signal: for a top-frame request it
        // is the event URL itself. On both platforms, trust the document that
        // committed, but never while a navigation is in flight: the page still on
        // screen may be a different one.
        if (navigationInFlightRef.current) return false

        return isConnector(committedDocumentUrlRef.current)
      },
      [connectorOrigin]
    )

    const connectorUrl = useMemo(() => {
      if (!sdkAgent || !connectorOrigin) return null

      const url = new URL(connectorOrigin)

      // For normal parameters, just append them directly
      url.searchParams.append('mode', 'webview')
      url.searchParams.append('agent', sdkAgent)

      if (themeMode) {
        url.searchParams.append('theme_mode', themeMode)
      }

      if (hasConfiguredAppLauncherUrl) {
        // For the oauth_redirect_url, we need to be careful
        // If it's already encoded, we need to decode it once to prevent
        // the automatic encoding that happens with searchParams.append
        if (isEncoded(safeAppLauncherUrl)) {
          const decodedOnce = decodeURIComponent(safeAppLauncherUrl)
          url.searchParams.append('oauth_redirect_url', decodedOnce)
        } else {
          url.searchParams.append('oauth_redirect_url', safeAppLauncherUrl)
        }
      }

      if (preflightAttempt > 0) {
        // Bust any cached document so "Try again" re-runs the module graph.
        url.searchParams.append('_quiltt_retry', String(preflightAttempt))
      }

      return url.toString()
    }, [
      connectorOrigin,
      hasConfiguredAppLauncherUrl,
      preflightAttempt,
      safeAppLauncherUrl,
      sdkAgent,
      themeMode,
    ])

    // An unusable connector ID cannot be fixed by retrying, so report it rather
    // than leaving the Connector on its loading screen.
    useEffect(() => {
      if (!connectorOrigin) {
        setPreFlightCheck({ checked: true, error: INVALID_CONNECTOR_ID_MESSAGE })
      }
    }, [connectorOrigin])

    useEffect(() => {
      if (preFlightCheck.checked || !connectorUrl || !errorReporter) return

      let cancelled = false
      const fetchDataAndSetState = async () => {
        const connectorUrlStatus = await checkConnectorUrl(connectorUrl, errorReporter)
        if (!cancelled) setPreFlightCheck(connectorUrlStatus)
      }
      fetchDataAndSetState()

      return () => {
        cancelled = true
      }
    }, [connectorUrl, errorReporter, preFlightCheck.checked])

    const initInjectedJavaScript = useCallback(() => {
      if (!connectorOrigin) return

      // The Connector replaces token, connectionId and institution on every Options
      // message. A token that goes away is sent as null, which signs the Connector out;
      // an absent one leaves the Connector's own sign-in alone. While a provider token
      // is being validated, a previous session is never sent: a loaded Connector is
      // signed out, including one that signed in on its own, and nothing is sent before
      // it has loaded. A ready session is the provider token or one the app set after
      // it validated.
      let token: string | null | undefined
      if (providerToken) {
        if (sessionReady && sessionToken) {
          token = sessionToken
        } else if (handedTokenRef.current || loadedRef.current || optionsReadyRef.current) {
          token = null
        } else {
          return
        }
      } else {
        token = sessionToken ?? (handedTokenRef.current ? null : undefined)
      }
      if (token) handedTokenRef.current = true
      const options = JSON.stringify({
        source: 'quiltt',
        type: 'Options',
        token,
        connectorId,
        connectionId,
        institution,
      })

      // The script runs in whichever document is on screen, so it refuses to hand the
      // session to anything but the Connector origin. Each message remounts the
      // Connector, so a document only hears about options it does not have yet.
      const script = `(function () {
  if (window.location.origin !== ${JSON.stringify(connectorOrigin)}) {
    return;
  }
  var options = ${options};
  var serialized = JSON.stringify(options);
  if (window.__quilttOptions === serialized) {
    return;
  }
  window.__quilttOptions = serialized;
  window.postMessage(options);
})();`
      webViewRef.current?.injectJavaScript(script)
    }, [
      connectionId,
      connectorId,
      connectorOrigin,
      institution,
      providerToken,
      sessionReady,
      sessionToken,
    ])

    // The Load callback runs in a queued frame, so it calls the latest sender
    // rather than the one captured when the handshake arrived.
    const initInjectedJavaScriptRef = useRef(initInjectedJavaScript)

    // Keep a loaded Connector in step with the session and props.
    useEffect(() => {
      initInjectedJavaScriptRef.current = initInjectedJavaScript
      if (optionsReadyRef.current) initInjectedJavaScript()
    }, [initInjectedJavaScript])

    const isQuilttEvent = useCallback((url: URL) => url.protocol === 'quilttconnector:', [])

    const clearLocalStorage = useCallback(() => {
      const script = 'localStorage.clear();'
      webViewRef.current?.injectJavaScript(script)
    }, [])

    const clearStartupTimer = useCallback(() => {
      if (startupTimerRef.current) {
        clearTimeout(startupTimerRef.current)
        startupTimerRef.current = null
      }
    }, [])

    const markStartupSettled = useCallback(() => {
      handshakeRef.current = true
      clearStartupTimer()
      setStartupResolved(true)
    }, [clearStartupTimer])

    const rememberDocument = useCallback((url: string | undefined) => {
      if (!url) return

      try {
        const { protocol } = new URL(url)
        // Opaque documents cannot carry the bridge, so recording one would only
        // revoke trust for the page that is still displayed.
        if (protocol !== 'https:' && protocol !== 'http:') return
      } catch {
        return
      }

      committedDocumentUrlRef.current = url
    }, [])

    const restoreOptionsReadiness = useCallback(() => {
      trustedLoadInFlightRef.current = false
      if (optionsReadyBeforeNavigationRef.current === null) return
      optionsReadyRef.current = optionsReadyBeforeNavigationRef.current
      optionsReadyBeforeNavigationRef.current = null
    }, [])

    const handleLoadStart = useCallback(() => {
      // The page on screen is still the previous one while this navigation is
      // in flight, so its sender cannot be trusted until the load settles.
      if (optionsReadyBeforeNavigationRef.current === null) {
        optionsReadyBeforeNavigationRef.current = optionsReadyRef.current
      }
      trustedLoadInFlightRef.current = false
      navigationInFlightRef.current = true
      pendingLoadMetadataRef.current = null
      // A new document may not be listening yet, and the options script would record a
      // message it missed as delivered, so changes wait for that document's Load.
      optionsReadyRef.current = false
    }, [])

    const onLoadEnd = useCallback(
      (event?: WebViewNavigationEvent | WebViewErrorEvent) => {
        navigationInFlightRef.current = false

        if (event && 'description' in event.nativeEvent) {
          restoreOptionsReadiness()
        }

        // Only a completed load replaces the committed document; a failed
        // provisional load leaves the previous page on screen.
        if (event && !('description' in event.nativeEvent)) {
          const readyFromTrustedLoad = trustedLoadInFlightRef.current
          trustedLoadInFlightRef.current = false
          optionsReadyBeforeNavigationRef.current = null
          if (!readyFromTrustedLoad) optionsReadyRef.current = false
          rememberDocument(event.nativeEvent.url)

          const pending = pendingLoadMetadataRef.current
          pendingLoadMetadataRef.current = null

          // A handshake that arrived while the document was still uncommitted
          // (a redirect chain back to the Connector) could not be told apart
          // from a forgery until now. Only a Load is ever held: an exit is the
          // one thing a page cannot be given the benefit of the doubt about.
          if (pending && isConnectorDocumentUrl(committedDocumentUrlRef.current ?? undefined)) {
            // No-op in a document that already received its options. Readiness
            // belongs to this document, whether or not an earlier one loaded.
            initInjectedJavaScript()
            optionsReadyRef.current = true

            if (!loadedRef.current) {
              // A held handshake cannot prove the Connector booted, only that it
              // committed, so it stops the timeout without marking the document
              // loaded: the error handlers and the failure report stay armed.
              // The committed document does clear a timeout screen, which would
              // otherwise keep covering a Connector that just finished loading.
              clearStartupTimer()
              setStartupResolved(true)
              setStartupFailure(null)
              onEvent?.(ConnectorSDKEventType.Load, pending)
              onLoad?.(pending)
            }
          }
        }

        if (Platform.OS === 'ios') {
          webViewRef.current?.injectJavaScript(disableHeaderScrollScript)
        }
      },
      [
        clearStartupTimer,
        initInjectedJavaScript,
        isConnectorDocumentUrl,
        onEvent,
        onLoad,
        rememberDocument,
        restoreOptionsReadiness,
      ]
    )

    const reportStartupFailure = useCallback(
      (failure: ConnectorSDKCallbackError) => {
        void errorReporter?.notify(new Error(failure.message), {
          connectorUrl,
          errorCode: failure.code,
          statusCode: failure.statusCode,
          failedUrl: failure.url,
        })
      },
      [connectorUrl, errorReporter]
    )

    const notifyStartupFailure = useCallback(
      (
        failure: ConnectorSDKCallbackError,
        options: { terminal: boolean; overlay?: boolean; report?: boolean }
      ) => {
        setStartupFailure({ failure, overlay: options.overlay ?? false })
        handshakeRef.current = true
        clearStartupTimer()

        if (failureNotifiedRef.current) return
        failureNotifiedRef.current = true

        const metadata: ConnectorSDKCallbackMetadata = { connectorId, error: failure }
        onEvent?.(ConnectorSDKEventType.ExitError, metadata)

        if (options.terminal) {
          exitNotifiedRef.current = true
          onExit?.(ConnectorSDKEventType.ExitError, metadata)
          onExitError?.(metadata)
        }

        if (options.report) reportStartupFailure(failure)
      },
      [clearStartupTimer, connectorId, onEvent, onExit, onExitError, reportStartupFailure]
    )

    // The readiness watchdog reads this instead of depending on the callback
    // identity: a parent rerender with new inline handlers must not restart the
    // timeout, or a failed startup can be postponed indefinitely.
    const notifyStartupFailureRef = useRef(notifyStartupFailure)
    useEffect(() => {
      notifyStartupFailureRef.current = notifyStartupFailure
    }, [notifyStartupFailure])

    const handleExit = useCallback(
      (failure: ConnectorSDKCallbackError) => {
        if (exitNotifiedRef.current) return
        exitNotifiedRef.current = true

        const metadata: ConnectorSDKCallbackMetadata = { connectorId, error: failure }
        onExit?.(ConnectorSDKEventType.ExitError, metadata)
        onExitError?.(metadata)
      },
      [connectorId, onExit, onExitError]
    )

    const handleRetry = useCallback(() => {
      clearStartupTimer()
      failureNotifiedRef.current = false
      exitNotifiedRef.current = false
      handshakeRef.current = false
      loadedRef.current = false
      optionsReadyRef.current = false
      optionsReadyBeforeNavigationRef.current = null
      trustedLoadInFlightRef.current = false
      setStartupResolved(false)
      setStartupFailure(null)
      setWebViewKey((key) => key + 1)
      setPreflightAttempt((attempt) => attempt + 1)
      setPreFlightCheck({ checked: false })
    }, [clearStartupTimer])

    const handleWebViewMessage = useCallback(
      (event: WebViewMessageEvent) => {
        let payload: unknown
        try {
          payload = JSON.parse(event.nativeEvent.data)
        } catch {
          return
        }
        if (!payload || typeof payload !== 'object') return

        const message = payload as Record<string, unknown>
        if (message.source !== 'quiltt') return
        if (!isConnectorDocumentUrl(event.nativeEvent.url)) return

        if (message.type === 'startup_state') {
          // The reply races the recovery it was meant to explain: a late Load
          // that arrived after the check was injected already proves the
          // handshake was not lost, so nothing is worth reporting.
          if (loadedRef.current) return

          if (message.booted === true) {
            void errorReporter?.notify(
              new Error('Connector booted but the Load handshake was not received'),
              { connectorUrl, errorCode: 'startup_timeout' }
            )
          }
          return
        }

        // The watchdog injects the boot-marker check *after* a timeout has
        // already resolved the handshake, so that reply has to be read before
        // this guard or it is always discarded.
        if (handshakeRef.current) return

        if (message.type !== 'startup_error' || message.code !== 'asset_load_failed') return
        if (typeof message.url !== 'string' || !isTrustedQuilttUrl(message.url)) return

        setStartupResolved(true)
        notifyStartupFailure(
          {
            code: 'asset_load_failed',
            message:
              typeof message.message === 'string'
                ? message.message
                : 'A required Connector asset could not be loaded.',
            url: message.url,
          },
          { terminal: true, report: true }
        )
      },
      [connectorUrl, errorReporter, isConnectorDocumentUrl, notifyStartupFailure]
    )

    const handleWebViewError = useCallback(
      (event: WebViewErrorEvent) => {
        // A failed navigation settles the in-flight state and leaves the
        // previous document on screen, so restore its readiness.
        navigationInFlightRef.current = false
        restoreOptionsReadiness()

        if (handshakeRef.current || loadedRef.current) return

        const { code, description, url } = event.nativeEvent
        // iOS reports cancelled navigations as -999; they are not failures.
        if (Platform.OS === 'ios' && code === -999) return

        notifyStartupFailure(
          {
            code: 'webview_failed',
            message: description || 'The Connector could not be displayed.',
            // The host renders and may follow this URL, and any page in the
            // WebView can choose it, so keep it only when it is a Quiltt one.
            url: url && isTrustedQuilttUrl(url) ? url : undefined,
          },
          { terminal: false, report: true }
        )
      },
      [notifyStartupFailure, restoreOptionsReadiness]
    )

    const handleWebViewHttpError = useCallback(
      (event: WebViewHttpErrorEvent) => {
        if (handshakeRef.current || loadedRef.current) return

        const { description, statusCode, url } = event.nativeEvent
        notifyStartupFailure(
          {
            code: 'webview_failed',
            message: description || `The Connector responded with HTTP ${statusCode}.`,
            statusCode,
            url: url && isTrustedQuilttUrl(url) ? url : undefined,
          },
          { terminal: false, report: true }
        )
      },
      [notifyStartupFailure]
    )

    const handleQuilttEvent = useCallback(
      (url: URL, trusted: boolean) => {
        const eventType = url.host

        url.searchParams.delete('source')
        url.searchParams.append('connectorId', connectorId)
        const metadata = parseMetadata(url, connectorId)

        if (!trusted) {
          if (eventType !== 'Load') return

          // A handshake from a sender we cannot confirm is either a redirect
          // chain back to the Connector or a forgery, so the callback waits for
          // `onLoadEnd` to name the committed document. Exits are not held: an
          // unattributable exit cannot be told apart from a forged one, and a
          // genuine startup failure already reaches the host through the
          // origin-checked message bridge.
          pendingLoadMetadataRef.current = metadata

          // The options script only posts from a Connector document, so
          // delivering them here is safe and keeps the session prompt.
          initInjectedJavaScript()
          return
        }

        const isExitEvent = isTerminalEvent(eventType)

        // Only the Load handshake or a terminal exit ends the startup window.
        // An earlier event (Authenticate, Navigate, or an unknown one) must not
        // silence the watchdog or the native error handlers: if Load then never
        // arrives, the user is left with neither a timeout nor an error.
        if (eventType === 'Load' || isExitEvent) markStartupSettled()

        // A startup failure may already have notified through the native
        // monitor or watchdog before the page's own ExitError arrives. Do not
        // fire the terminal callbacks twice for the same startup.
        if (isExitEvent && exitNotifiedRef.current) return

        requestAnimationFrame(() => {
          const eventType = url.host
          switch (eventType) {
            case 'Load':
              console.log('Event: Load')
              loadedRef.current = true
              setStartupFailure(null)
              initInjectedJavaScriptRef.current()
              optionsReadyRef.current = true
              if (navigationInFlightRef.current) trustedLoadInFlightRef.current = true
              onEvent?.(ConnectorSDKEventType.Load, metadata)
              onLoad?.(metadata)
              break
            case 'ExitAbort':
              console.log('Event: ExitAbort')
              clearLocalStorage()
              onEvent?.(ConnectorSDKEventType.ExitAbort, metadata)
              onExit?.(ConnectorSDKEventType.ExitAbort, metadata)
              onExitAbort?.(metadata)
              break
            case 'ExitError':
              console.log('Event: ExitError')
              clearLocalStorage()
              failureNotifiedRef.current = true
              exitNotifiedRef.current = true
              // A page-level asset failure arrives as an ExitError with a
              // reason. Keep the screen actionable instead of inert.
              if (!loadedRef.current && metadata.error?.code === 'asset_load_failed') {
                setStartupFailure({ failure: metadata.error, overlay: false })
              }
              onEvent?.(ConnectorSDKEventType.ExitError, metadata)
              onExit?.(ConnectorSDKEventType.ExitError, metadata)
              onExitError?.(metadata)
              break
            case 'ExitSuccess':
              console.log('Event: ExitSuccess')
              clearLocalStorage()
              onEvent?.(ConnectorSDKEventType.ExitSuccess, metadata)
              onExit?.(ConnectorSDKEventType.ExitSuccess, metadata)
              onExitSuccess?.(metadata)
              break
            case 'Authenticate':
              console.log('Event: Authenticate')
              // Intentionally no callback: Authenticate is a no-op on mobile,
              // matching the Android and iOS SDKs.
              break
            case 'Navigate': {
              console.log('Event: Navigate')
              const navigateUrl = url.searchParams.get('url')

              if (!hasConfiguredAppLauncherUrl) {
                const errorMessage = 'OAuth redirect requires `appLauncherUrl` to be configured.'
                console.error(errorMessage)
                // Terminal: reporting a startup timeout on top of it would
                // notify a second, unrelated failure.
                markStartupSettled()
                onEvent?.(ConnectorSDKEventType.ExitError, metadata)
                onExit?.(ConnectorSDKEventType.ExitError, metadata)
                onExitError?.(metadata)
                break
              }

              if (navigateUrl) {
                const onOAuthFailure = () => {
                  onEvent?.(ConnectorSDKEventType.ExitError, metadata)
                  onExit?.(ConnectorSDKEventType.ExitError, metadata)
                  onExitError?.(metadata)
                }

                if (isEncoded(navigateUrl)) {
                  try {
                    const decodedUrl = decodeURIComponent(navigateUrl)
                    handleOAuthUrl(decodedUrl, onOAuthFailure)
                  } catch (_error) {
                    console.error('Navigate URL decoding failed, using original')
                    handleOAuthUrl(navigateUrl, onOAuthFailure)
                  }
                } else {
                  handleOAuthUrl(navigateUrl, onOAuthFailure)
                }
              } else {
                console.error('Navigate URL missing from request')
              }
              break
            }
            // NOTE: The `OauthRequested` is deprecated and should not be used
            default:
              console.log(`Unhandled event: ${eventType}`)
              break
          }
        })
      },
      [
        clearLocalStorage,
        connectorId,
        initInjectedJavaScript,
        markStartupSettled,
        onEvent,
        onExit,
        onExitAbort,
        onExitError,
        onExitSuccess,
        hasConfiguredAppLauncherUrl,
        onLoad,
      ]
    )

    const requestHandler = useCallback(
      (request: ShouldStartLoadRequest) => {
        const url = new URL(request.url)

        if (isQuilttEvent(url)) {
          handleQuilttEvent(url, isTrustedEventSender(request))
          return false
        }

        return true
      },
      [handleQuilttEvent, isQuilttEvent, isTrustedEventSender]
    )

    // Expose method to handle OAuth callbacks from parent component
    useImperativeHandle(
      ref,
      () => ({
        handleOAuthCallback: (callbackUrl: string) => {
          try {
            console.log('Handling OAuth callback:', callbackUrl)
            const url = new URL(callbackUrl)

            // Extract OAuth callback parameters
            const oauthParams: Record<string, string> = {}
            url.searchParams.forEach((value, key) => {
              oauthParams[key] = value
            })

            // Send OAuth callback data to the connector via postMessage
            // This preserves the connector's state and allows events to fire properly
            const message = {
              source: 'quiltt',
              type: 'OAuthCallback',
              data: {
                url: callbackUrl,
                params: oauthParams,
              },
            }

            const script = `
              (function() {
                try {
                  window.postMessage(${JSON.stringify(message)});
                  console.log('OAuth callback message sent to connector');
                } catch (e) {
                  console.error('Failed to send OAuth callback message:', e);
                }
              })();
              true;
            `

            webViewRef.current?.injectJavaScript(script)
          } catch (error) {
            console.error('Error handling OAuth callback:', error)
          }
        },
      }),
      []
    )

    const preflightFailure = useMemo<ConnectorSDKCallbackError | null>(() => {
      if (!preFlightCheck.error) return null

      return {
        code: preFlightCheck.errorCode ?? 'preflight_failed',
        message: preFlightCheck.error,
        statusCode: preFlightCheck.statusCode,
        url: preFlightCheck.failedUrl,
      }
    }, [preFlightCheck])

    // Fire detection-time callbacks for preflight failures. Asset failures are
    // unrecoverable and notify terminally here; other preflight failures notify
    // on the Exit press so a transient network error does not close the
    // Connector before the user sees the screen.
    useEffect(() => {
      if (!preflightFailure || failureNotifiedRef.current) return

      notifyStartupFailure(preflightFailure, {
        terminal: preflightFailure.code === 'asset_load_failed',
        report: false,
      })
    }, [preflightFailure, notifyStartupFailure])

    // A new `source` starts a new document, so per-document startup state must
    // not carry over: a stale `handshakeRef`/`loadedRef` makes the watchdog and
    // the native error handlers ignore the new document's failures, and a stale
    // preflight verdict would keep showing the previous URL's result.
    //
    // Declared after the preflight notifier so that notifier still sees the
    // previous verdict as already reported during the commit that changes the
    // URL.
    const documentUrlRef = useRef(connectorUrl)
    useEffect(() => {
      if (documentUrlRef.current === connectorUrl) return
      documentUrlRef.current = connectorUrl

      clearStartupTimer()
      handshakeRef.current = false
      loadedRef.current = false
      optionsReadyRef.current = false
      optionsReadyBeforeNavigationRef.current = null
      trustedLoadInFlightRef.current = false
      // A session failure can be reported before the URL is known, so the first
      // URL resolution must not clear the guards it set: a later preflight
      // result would notify the same startup a second time.
      if (!sessionFailure) {
        failureNotifiedRef.current = false
        exitNotifiedRef.current = false
      }
      navigationInFlightRef.current = false
      pendingLoadMetadataRef.current = null
      // The WebView remounts on a new `source`, which is the only document it
      // opens with until that load starts.
      committedDocumentUrlRef.current = connectorUrl
      setStartupResolved(false)
      setStartupFailure(null)
      // A failing preflight verdict belongs to the old URL and would otherwise
      // keep the error screen up (the preflight never re-runs once checked). A
      // passing verdict is best-effort, so keep it rather than tearing the
      // WebView down on every theme change.
      //
      // An unusable connector ID resolves to no URL: that verdict is queued by
      // the connectorId effect, which does not run again, so keep it.
      setPreFlightCheck((current) => (connectorUrl && current.error ? { checked: false } : current))
    }, [clearStartupTimer, connectorUrl, sessionFailure])

    // Readiness watchdog: a page that never sends Load must not leave the user
    // on a native loading screen forever. The deadline belongs to the startup
    // attempt, so callback identity is deliberately absent from the
    // dependencies.
    useEffect(() => {
      if (!sessionReady) return
      if (!preFlightCheck.checked || preFlightCheck.error || !connectorUrl || !errorReporter) return
      if (startupResolved || startupFailure || loadedRef.current) return

      const timer = setTimeout(() => {
        if (loadedRef.current || startupResolved) return

        notifyStartupFailureRef.current(
          {
            code: 'startup_timeout',
            message: 'The Connector did not finish loading. Check your connection and try again.',
          },
          { terminal: false, overlay: true, report: true }
        )
        webViewRef.current?.injectJavaScript(BOOT_MARKER_CHECK_SCRIPT)
      }, startupTimeoutMs)

      startupTimerRef.current = timer

      return () => {
        clearTimeout(timer)
        if (startupTimerRef.current === timer) startupTimerRef.current = null
      }
    }, [
      connectorUrl,
      errorReporter,
      preFlightCheck.checked,
      preFlightCheck.error,
      sessionReady,
      startupFailure,
      startupResolved,
      startupTimeoutMs,
    ])

    const activeFailure =
      (sessionFailure ? { failure: sessionFailure, overlay: startupResolved } : null) ??
      startupFailure ??
      (preflightFailure ? { failure: preflightFailure, overlay: false } : null)
    const failureCode = activeFailure?.failure.code
    const canRetry = failureCode === 'asset_load_failed'
    const errorTitle =
      failureCode === 'startup_timeout'
        ? 'The Connector is taking too long to load.'
        : failureCode === 'session_unavailable'
          ? 'Unable to verify your session.'
          : 'Unable to load the Connector.'

    // Error first: an unusable connector ID leaves `connectorUrl` null, which
    // the loading guard below would otherwise treat as "still loading".
    if (activeFailure && !activeFailure.overlay) {
      return (
        <ErrorScreen
          testId="error-screen"
          title={errorTitle}
          error={activeFailure.failure.message}
          ctaLabel={canRetry ? 'Try again' : 'Exit'}
          cta={canRetry ? handleRetry : () => handleExit(activeFailure.failure)}
        />
      )
    }

    if (!startupResolved && !sessionReady) {
      return <LoadingScreen testId="loading-screen" />
    }

    if (!preFlightCheck.checked || !connectorUrl) {
      return <LoadingScreen testId="loading-screen" />
    }

    return (
      <AndroidSafeAreaView testId={testId}>
        <View style={styles.container}>
          <WebView
            key={webViewKey}
            ref={webViewRef}
            // Plaid keeps sending window.location = 'about:srcdoc' and causes some noise in RN
            domStorageEnabled // To enable localStorage in Android webview
            injectedJavaScriptBeforeContentLoaded={STARTUP_MONITOR_SCRIPT}
            javaScriptEnabled
            onError={handleWebViewError}
            onHttpError={handleWebViewHttpError}
            onLoadEnd={onLoadEnd}
            onLoadStart={handleLoadStart}
            onMessage={handleWebViewMessage}
            onShouldStartLoadWithRequest={requestHandler}
            originWhitelist={['*']}
            scrollEnabled={true} // Enables scrolling within the WebView
            showsHorizontalScrollIndicator={false}
            showsVerticalScrollIndicator={false}
            source={{ uri: connectorUrl }}
            style={styles.webview}
            testID="webview"
            webviewDebuggingEnabled
            {...(Platform.OS === 'ios'
              ? {
                  allowsBackForwardNavigationGestures: false, // Disables swipe to go back/forward
                  allowsInlineMediaPlayback: true, // Allows videos to play inline
                  automaticallyAdjustContentInsets: false, // Disables automatic padding adjustments
                  bounces: false, // Controls the bouncing effect when scrolling past content boundaries
                  contentInsetAdjustmentBehavior: 'never', // Controls how safe area insets modify content
                  dataDetectorTypes: 'none', // Disables automatic data detection (phone numbers, links, etc.)
                  decelerationRate: 'normal', // Controls scroll deceleration speed
                  keyboardDisplayRequiresUserAction: false, // Allows programmatic keyboard display
                  scrollEventThrottle: 16, // Optimize scroll performance (throttle scroll events)
                  // The native overlay covers the window between the document
                  // load and the React app mounting. React's LaunchScreen only
                  // exists after the bundle executes.
                  startInLoadingState: false,
                }
              : {
                  androidLayerType: 'hardware', // Use hardware acceleration for rendering
                  cacheEnabled: true, // Enable caching
                  cacheMode: 'LOAD_DEFAULT', // Revalidate the stable entry against the current build
                  overScrollMode: 'never', // Disable overscroll effect
                })}
          />
          {!startupResolved && !startupFailure && (
            <View style={styles.overlay} pointerEvents="none">
              <LoadingScreen testId="loading-overlay" />
            </View>
          )}
          {activeFailure?.overlay && (
            <View style={styles.overlay}>
              <ErrorScreen
                testId="error-screen"
                title={errorTitle}
                error={activeFailure.failure.message}
                ctaLabel="Exit"
                cta={() => handleExit(activeFailure.failure)}
              />
            </View>
          )}
        </View>
      </AndroidSafeAreaView>
    )
  }
)

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  overlay: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    backgroundColor: '#F3F4F6',
  },
  webview: {
    flex: 1,
    overflow: 'hidden', // Prevent content from overflowing
    backgroundColor: 'transparent',
  },
})

QuilttConnector.displayName = 'QuilttConnector'

export type { PreFlightCheck }
export { checkConnectorUrl, QuilttConnector }
