import { createRef, forwardRef } from 'react'
import { Linking, Platform } from 'react-native'

import type { MockInstance } from 'vitest'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, fireEvent, render, waitFor } from '@testing-library/react-native'

import vm from 'node:vm'
import { ConnectorSDKEventType } from '@quiltt/core'

import {
  checkConnectorUrl,
  handleOAuthUrl,
  QuilttConnector,
  type QuilttConnectorHandle,
} from '@/components/QuilttConnector'

import { COMPLETE_URLS, connectorSmartEncode, encodeTimes } from '../fixtures/urls'

// Store WebView props for testing
let capturedWebViewProps: any = null
let capturedWebViewRef: any = null

const { notifyMock } = vi.hoisted(() => ({
  notifyMock: vi.fn((_error: Error, _context?: Record<string, unknown>) => Promise.resolve()),
}))

// Mock ErrorReporter before importing QuilttConnector
vi.mock('@/utils/error/ErrorReporter', () => ({
  ErrorReporter: class {
    notify = notifyMock
  },
}))

// Mock WebView component with proper ref support using forwardRef
vi.mock('react-native-webview', () => ({
  WebView: forwardRef((props: any, ref: any) => {
    capturedWebViewProps = { ...props } // Synchronous capture
    capturedWebViewRef = ref // Capture the ref
    return null
  }),
}))

const sessionMocks = vi.hoisted(() => ({
  current: { token: 'test-token' } as { token: string } | null,
  restored: undefined as boolean | undefined,
}))

const authStateMocks = vi.hoisted(() => ({
  current: { status: 'none' } as {
    token?: string
    status: 'none' | 'pending' | 'validated' | 'rejected' | 'failed' | 'skipped'
    sessionReplaced?: true
  },
}))

// Mock Quiltt React
vi.mock('@quiltt/react', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@quiltt/react')>()
  return {
    ...actual,
    useQuilttSession: () => ({ session: sessionMocks.current, restored: sessionMocks.restored }),
  }
})

vi.mock('@quiltt/react/internal', () => ({
  useQuilttAuthState: () => authStateMocks.current,
}))

// Helper to create a mock Response
const createMockResponse = (status: number, body: any): Response => {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'Content-Type': 'application/json',
    },
  })
}

describe('QuilttConnector', () => {
  const defaultProps = {
    testId: 'test-connector',
    connectorId: 'test-connector',
    connectionId: 'test-connection',
    institution: 'test-bank',
    appLauncherUrl: 'https://oauth.test.com/',
    themeMode: 'dark' as const,
    onEvent: vi.fn(),
    onLoad: vi.fn(),
    onExit: vi.fn(),
    onExitSuccess: vi.fn(),
    onExitAbort: vi.fn(),
    onExitError: vi.fn(),
  }

  let fetchSpy: MockInstance

  beforeEach(() => {
    fetchSpy = vi.spyOn(global, 'fetch')
    vi.spyOn(Linking, 'openURL').mockImplementation(() => Promise.resolve(true))
    capturedWebViewProps = null
    capturedWebViewRef = null
    sessionMocks.current = { token: 'test-token' }
    sessionMocks.restored = undefined
    authStateMocks.current = { status: 'none' }

    // Mock successful fetch for all tests by default
    fetchSpy.mockResolvedValue(createMockResponse(200, { ok: true }))
  })

  afterEach(() => {
    vi.clearAllMocks()
  })

  const FAILING_ASSET_URL = 'https://cdn.quiltt.io/vite/assets/ScreenInspector--LK1I1V8.js'
  const CONNECTOR_DOCUMENT_URL = 'https://test-connector.quiltt.app/?mode=webview'

  // iOS reports a top-frame request's own URL as `mainDocumentURL`.
  const iosRequest = (url: string) => ({ url, isTopFrame: true, mainDocumentURL: url })
  const CONNECTOR_HTML = `<!doctype html><html><head>
    <link rel="modulepreload" href="${FAILING_ASSET_URL}">
    <script type="module" src="https://cdn.quiltt.io/vite/connector/application.js"></script>
  </head><body><div id="root"></div></body></html>`

  const mockConnectorDocument = (failingAssetUrl?: string) => {
    fetchSpy.mockImplementation((input, init) => {
      if (init?.method === 'HEAD') {
        const status = failingAssetUrl && String(input) === failingAssetUrl ? 404 : 200
        return Promise.resolve(new Response(null, { status }))
      }

      return Promise.resolve(
        new Response(CONNECTOR_HTML, {
          status: 200,
          headers: { 'Content-Type': 'text/html' },
        })
      )
    })
  }

  describe('handleOAuthUrl', () => {
    beforeEach(() => {
      vi.clearAllMocks()
      vi.mocked(Linking.openURL).mockResolvedValue(true)
    })

    it('should handle null or undefined URLs', async () => {
      const onFailure = vi.fn()

      await handleOAuthUrl(null, onFailure)
      expect(onFailure).toHaveBeenCalledWith(expect.any(Error))

      onFailure.mockClear()
      await handleOAuthUrl(undefined, onFailure)
      expect(onFailure).toHaveBeenCalledWith(expect.any(Error))
    })

    it('should handle empty string URLs', async () => {
      const onFailure = vi.fn()
      await handleOAuthUrl('', onFailure)
      expect(onFailure).toHaveBeenCalledWith(expect.any(Error))

      onFailure.mockClear()
      await handleOAuthUrl('   ', onFailure)
      expect(onFailure).toHaveBeenCalledWith(expect.any(Error))
    })

    it('should open the URL directly without a preflight check', async () => {
      const url = 'https://oauth.test.com/callback'
      await handleOAuthUrl(url)

      expect(Linking.openURL).toHaveBeenCalledWith(url)
      // Regression guard: `Linking.canOpenURL` is not authoritative on Android
      // 11+ (package visibility returns false while `openURL` would succeed),
      // so it must never gate the handoff
      expect(Linking.canOpenURL).not.toHaveBeenCalled()
    })

    it('should fire onFailure when openURL rejects', async () => {
      vi.mocked(Linking.openURL).mockRejectedValue(new Error('Cannot open'))

      const onFailure = vi.fn()
      await handleOAuthUrl('https://oauth.test.com/callback', onFailure)

      expect(onFailure).toHaveBeenCalledWith(expect.any(Error))
    })

    it('should not fall back to the raw double-encoded URL', async () => {
      const doubleEncodedUrl = 'https%3A%2F%2Foauth.test.com%2Fcallback%3Fcode%3Dabc%2520xyz'
      vi.mocked(Linking.openURL).mockRejectedValue(new Error('Cannot open'))

      const onFailure = vi.fn()
      await handleOAuthUrl(doubleEncodedUrl, onFailure)

      expect(Linking.openURL).toHaveBeenCalledTimes(1)
      expect(Linking.openURL).toHaveBeenCalledWith('https://oauth.test.com/callback?code=abc%20xyz')
      expect(onFailure).toHaveBeenCalledWith(expect.any(Error))
    })

    it('should normalize double-encoded URLs', async () => {
      const doubleEncodedUrl = 'https%3A%2F%2Foauth.test.com%2Fcallback%3Fcode%3Dtest%2520code'
      await handleOAuthUrl(doubleEncodedUrl)
      expect(Linking.openURL).toHaveBeenCalledWith(
        'https://oauth.test.com/callback?code=test%20code'
      )
    })

    it('should open a complete URL without decoding its escapes', async () => {
      const url = 'https://oauth.test.com/callback?code=test%2520code'
      await handleOAuthUrl(url)
      expect(Linking.openURL).toHaveBeenCalledWith(url)
    })

    it('should report failure instead of throwing when the URL has a malformed escape sequence', async () => {
      const malformedUrl = 'https%3A%2F%2Foauth.test.com%2Fcallback%3Fcode%3Dabc%2520%ZZxyz'

      const onFailure = vi.fn()
      await expect(handleOAuthUrl(malformedUrl, onFailure)).resolves.toBeUndefined()

      expect(Linking.openURL).not.toHaveBeenCalled()
      expect(onFailure).toHaveBeenCalledWith(expect.any(Error))
    })

    it('should report a non-Error rejection as an Error', async () => {
      vi.mocked(Linking.openURL).mockRejectedValue('Cannot open')

      const onFailure = vi.fn()
      await handleOAuthUrl('https://oauth.test.com/callback', onFailure)

      expect(onFailure).toHaveBeenCalledWith(expect.any(Error))
      expect(onFailure.mock.calls[0][0].message).toBe('Cannot open')
    })

    it('should report failure once, without retrying a different URL, when a complete URL cannot be opened', async () => {
      const url = 'https://oauth.test.com/callback?code=test%2520code'
      vi.mocked(Linking.openURL).mockRejectedValue(new Error('Cannot open'))

      const onFailure = vi.fn()
      await handleOAuthUrl(url, onFailure)

      expect(Linking.openURL).toHaveBeenCalledTimes(1)
      expect(Linking.openURL).toHaveBeenCalledWith(url)
      expect(onFailure).toHaveBeenCalledTimes(1)
      expect(onFailure).toHaveBeenCalledWith(expect.any(Error))
    })

    it('should handle URL objects', async () => {
      const urlObject = new URL('https://oauth.test.com/callback')
      await handleOAuthUrl(urlObject)
      expect(Linking.openURL).toHaveBeenCalledWith('https://oauth.test.com/callback')
    })
  })

  describe('WebView Platform-Specific Props', () => {
    beforeEach(() => {
      // Mock successful fetch for all WebView tests
      fetchSpy.mockResolvedValue(createMockResponse(200, { ok: true }))

      // Reset capturedWebViewProps
      capturedWebViewProps = null
    })

    it('should have correct common props regardless of platform', async () => {
      Platform.OS = 'ios'

      const { rerender } = render(<QuilttConnector {...defaultProps} />)

      // Wait for pre-flight check to complete
      await waitFor(() => {
        expect(capturedWebViewProps).toBeTruthy()
      })

      // Force a rerender to ensure props are captured
      rerender(<QuilttConnector {...defaultProps} />)

      // Verify all common props
      expect(capturedWebViewProps.testID).toBe('webview')
      expect(capturedWebViewProps.originWhitelist).toEqual(['*'])
      expect(capturedWebViewProps.source.uri).toContain('quiltt.app')
      expect(capturedWebViewProps.source.uri).toContain('theme_mode=dark')
      expect(capturedWebViewProps.javaScriptEnabled).toBe(true)
      expect(capturedWebViewProps.domStorageEnabled).toBe(true)
      expect(capturedWebViewProps.webviewDebuggingEnabled).toBe(true)
      expect(capturedWebViewProps.scrollEnabled).toBe(true)
      expect(capturedWebViewProps.showsVerticalScrollIndicator).toBe(false)
      expect(capturedWebViewProps.showsHorizontalScrollIndicator).toBe(false)
      expect(typeof capturedWebViewProps.onError).toBe('function')
      expect(typeof capturedWebViewProps.onHttpError).toBe('function')
      expect(typeof capturedWebViewProps.onMessage).toBe('function')
      expect(capturedWebViewProps.injectedJavaScriptBeforeContentLoaded).toContain(
        '__quilttStartupMonitorInstalled'
      )
    })

    it('should apply iOS specific props when platform is iOS', async () => {
      Platform.OS = 'ios'
      render(<QuilttConnector {...defaultProps} />)

      await waitFor(() => {
        expect(capturedWebViewProps).toBeTruthy()
        // Test iOS specific props
        expect(capturedWebViewProps.bounces).toBe(false)
        expect(capturedWebViewProps.decelerationRate).toBe('normal')
        expect(capturedWebViewProps.keyboardDisplayRequiresUserAction).toBe(false)
        expect(capturedWebViewProps.dataDetectorTypes).toBe('none')
        expect(capturedWebViewProps.allowsInlineMediaPlayback).toBe(true)
        expect(capturedWebViewProps.allowsBackForwardNavigationGestures).toBe(false)
        expect(capturedWebViewProps.startInLoadingState).toBe(false)
        expect(capturedWebViewProps.automaticallyAdjustContentInsets).toBe(false)
        expect(capturedWebViewProps.contentInsetAdjustmentBehavior).toBe('never')
        expect(capturedWebViewProps.scrollEventThrottle).toBe(16)

        // Ensure Android props are not present
        expect(capturedWebViewProps.androidLayerType).toBeUndefined()
        expect(capturedWebViewProps.cacheEnabled).toBeUndefined()
        expect(capturedWebViewProps.cacheMode).toBeUndefined()
        expect(capturedWebViewProps.overScrollMode).toBeUndefined()
      })
    })

    it('should apply Android specific props when platform is Android', async () => {
      Platform.OS = 'android'
      render(<QuilttConnector {...defaultProps} />)

      await waitFor(() => {
        expect(capturedWebViewProps).toBeTruthy()
        // Test Android specific props
        expect(capturedWebViewProps.androidLayerType).toBe('hardware')
        expect(capturedWebViewProps.cacheEnabled).toBe(true)
        expect(capturedWebViewProps.cacheMode).toBe('LOAD_DEFAULT')
        expect(capturedWebViewProps.overScrollMode).toBe('never')

        // Ensure iOS props are not present
        expect(capturedWebViewProps.bounces).toBeUndefined()
        expect(capturedWebViewProps.decelerationRate).toBeUndefined()
        expect(capturedWebViewProps.keyboardDisplayRequiresUserAction).toBeUndefined()
        expect(capturedWebViewProps.dataDetectorTypes).toBeUndefined()
        expect(capturedWebViewProps.allowsInlineMediaPlayback).toBeUndefined()
        expect(capturedWebViewProps.allowsBackForwardNavigationGestures).toBeUndefined()
        expect(capturedWebViewProps.startInLoadingState).toBeUndefined()
        expect(capturedWebViewProps.automaticallyAdjustContentInsets).toBeUndefined()
        expect(capturedWebViewProps.contentInsetAdjustmentBehavior).toBeUndefined()
        expect(capturedWebViewProps.scrollEventThrottle).toBeUndefined()
      })
    })

    it('should have a valid request handler function', async () => {
      Platform.OS = 'ios'
      render(<QuilttConnector {...defaultProps} />)

      await waitFor(() => {
        expect(capturedWebViewProps).toBeTruthy()
        expect(typeof capturedWebViewProps.onShouldStartLoadWithRequest).toBe('function')
      })
    })
  })

  describe('Component Rendering', () => {
    it('should render LoadingScreen during pre-flight check', () => {
      fetchSpy.mockImplementationOnce(() => new Promise(() => {})) // Never resolving promise
      const { getByTestId } = render(<QuilttConnector {...defaultProps} />)
      expect(getByTestId('loading-screen')).toBeTruthy()
    })

    it('should render ErrorScreen on pre-flight check failure', async () => {
      // Mock fetch to reject with a specific error after retries
      fetchSpy.mockRejectedValue(new Error('Network Error'))

      const { getByTestId } = render(<QuilttConnector {...defaultProps} />)

      // Wait for error screen to appear and loading screen to disappear
      await waitFor(
        () => {
          expect(() => getByTestId('loading-screen')).toThrow()
          expect(getByTestId('error-screen')).toBeTruthy()
        },
        { timeout: 6000 }
      ) // Increased timeout to account for retries
    })

    it('should render ErrorScreen for a connector ID that does not resolve to a Quiltt host', async () => {
      const { getByTestId } = render(<QuilttConnector {...defaultProps} connectorId="evil.com/x" />)

      await waitFor(() => {
        expect(getByTestId('error-screen')).toBeTruthy()
        expect(() => getByTestId('loading-screen')).toThrow()
      })

      // The WebView must never be pointed at the unvalidated host.
      expect(capturedWebViewProps).toBeNull()
    })

    it('should render webview if pre-flight check succeeds', async () => {
      // Mock successful fetch response
      fetchSpy.mockResolvedValueOnce(createMockResponse(200, { ok: true }))

      const { getByTestId } = render(<QuilttConnector {...defaultProps} />)

      await waitFor(
        () => {
          expect(() => getByTestId('loading-screen')).toThrow()
        },
        { timeout: 1000 }
      )
    })

    it('should call onExitError when the error screen exit button is pressed', async () => {
      fetchSpy.mockRejectedValue(new Error('Network Error'))
      const onExitError = vi.fn()

      const { getByText } = render(<QuilttConnector {...defaultProps} onExitError={onExitError} />)

      await waitFor(() => expect(getByText('Exit')).toBeTruthy(), { timeout: 6000 })

      fireEvent.press(getByText('Exit'))

      expect(onExitError).toHaveBeenCalledWith(
        expect.objectContaining({
          connectorId: 'test-connector',
          error: expect.objectContaining({ code: 'preflight_failed' }),
        })
      )
    })

    it('should not render once unmounted before the SDK agent resolves', async () => {
      const { unmount } = render(<QuilttConnector {...defaultProps} />)

      unmount()
      await new Promise((resolve) => setTimeout(resolve, 0))

      expect(capturedWebViewProps).toBeNull()
    })
  })

  describe('Connector URL parameters', () => {
    it('should omit optional parameters when no theme or app launcher URL is configured', async () => {
      const { appLauncherUrl: _appLauncherUrl, themeMode: _themeMode, ...props } = defaultProps
      const consoleLogSpy = vi.spyOn(console, 'log').mockImplementation(() => {})

      render(<QuilttConnector {...props} />)

      await waitFor(() => {
        expect(capturedWebViewProps).toBeTruthy()
      })

      const url = new URL(capturedWebViewProps.source.uri)
      expect(url.searchParams.get('mode')).toBe('webview')
      expect(url.searchParams.has('theme_mode')).toBe(false)
      expect(url.searchParams.has('oauth_redirect_url')).toBe(false)

      consoleLogSpy.mockRestore()
    })

    it('should append an app launcher URL that needs no encoding as-is', async () => {
      render(<QuilttConnector {...defaultProps} appLauncherUrl="com.example.app" />)

      await waitFor(() => {
        expect(capturedWebViewProps).toBeTruthy()
      })

      const url = new URL(capturedWebViewProps.source.uri)
      expect(url.searchParams.get('oauth_redirect_url')).toBe('com.example.app')
    })
  })

  describe('URL Checking', () => {
    it('should handle routable URL successfully', async () => {
      const mockErrorReporter = {
        notify: vi.fn().mockResolvedValue(undefined),
      } as any

      fetchSpy.mockResolvedValue(createMockResponse(200, { ok: true }))
      const result = await checkConnectorUrl('http://test.com', mockErrorReporter)
      expect(result).toEqual({ checked: true })
    })

    it('should retry on failure', async () => {
      const mockErrorReporter = {
        notify: vi.fn().mockResolvedValue(undefined),
      } as any

      fetchSpy
        .mockRejectedValueOnce(new Error('First failure'))
        .mockResolvedValueOnce(createMockResponse(200, { ok: true }))

      const result = await checkConnectorUrl('http://test.com', mockErrorReporter)
      expect(result).toEqual({ checked: true })
      expect(fetchSpy).toHaveBeenCalledTimes(2)
    })

    it('should treat HTTP 400 as a preflight failure', async () => {
      const mockErrorReporter = {
        notify: vi.fn().mockResolvedValue(undefined),
      } as any

      fetchSpy.mockResolvedValue(createMockResponse(400, {}))
      const result = await checkConnectorUrl('http://test.com', mockErrorReporter)

      expect(result.checked).toBe(true)
      expect(result.errorCode).toBe('preflight_failed')
      expect(result.statusCode).toBe(400)
      expect(mockErrorReporter.notify).toHaveBeenCalledTimes(1)
      expect(fetchSpy).toHaveBeenCalledTimes(1)
    })

    it('should treat HTTP 404 as a preflight failure', async () => {
      const mockErrorReporter = {
        notify: vi.fn().mockResolvedValue(undefined),
      } as any

      fetchSpy.mockResolvedValue(createMockResponse(404, {}))
      const result = await checkConnectorUrl('http://test.com', mockErrorReporter)

      expect(result.checked).toBe(true)
      expect(result.errorCode).toBe('preflight_failed')
      expect(result.statusCode).toBe(404)
      expect(mockErrorReporter.notify).toHaveBeenCalledTimes(1)
      expect(fetchSpy).toHaveBeenCalledTimes(1)
    })

    it('should report error after max retries', async () => {
      const mockErrorReporter = {
        notify: vi.fn().mockResolvedValue(undefined),
      } as any

      fetchSpy.mockRejectedValue(new Error('Network Error'))

      const result = await checkConnectorUrl('http://test.com', mockErrorReporter)

      expect(result.checked).toBe(true)
      expect(result.error).toBeDefined()
      expect(mockErrorReporter.notify).toHaveBeenCalled()
    })

    it('should retry an unroutable status and report the error once retries are exhausted', async () => {
      const mockErrorReporter = {
        notify: vi.fn().mockResolvedValue(undefined),
      } as any
      const consoleErrorSpy = vi.spyOn(console, 'error').mockImplementation(() => {})
      const consoleLogSpy = vi.spyOn(console, 'log').mockImplementation(() => {})

      fetchSpy.mockResolvedValue(createMockResponse(500, {}))

      const result = await checkConnectorUrl('http://test.com', mockErrorReporter)

      expect(fetchSpy).toHaveBeenCalledTimes(4)
      expect(result.checked).toBe(true)
      expect(result.error).toContain('Response status: 500')
      expect(mockErrorReporter.notify).toHaveBeenCalledTimes(1)

      consoleErrorSpy.mockRestore()
      consoleLogSpy.mockRestore()
    })

    it('should report a generic error when the request rejects without a value', async () => {
      const mockErrorReporter = {
        notify: vi.fn().mockResolvedValue(undefined),
      } as any
      const consoleErrorSpy = vi.spyOn(console, 'error').mockImplementation(() => {})
      const consoleLogSpy = vi.spyOn(console, 'log').mockImplementation(() => {})

      fetchSpy.mockRejectedValue(undefined)

      const result = await checkConnectorUrl('http://test.com', mockErrorReporter)

      expect(result).toEqual(
        expect.objectContaining({
          checked: true,
          error: 'An error occurred while checking the Connector URL',
        })
      )
      expect(mockErrorReporter.notify).toHaveBeenCalledWith(
        expect.any(Error),
        expect.objectContaining({
          connectorUrl: 'http://test.com',
          errorCode: 'preflight_failed',
        })
      )

      consoleErrorSpy.mockRestore()
      consoleLogSpy.mockRestore()
    })

    it('should surface a missing modulepreload asset as an asset failure', async () => {
      const mockErrorReporter = {
        notify: vi.fn().mockResolvedValue(undefined),
      } as any
      const failingAsset = 'https://cdn.quiltt.io/vite/assets/ScreenInspector--LK1I1V8.js'
      const html = `<!doctype html><html><head>
        <link rel="modulepreload" href="${failingAsset}">
        <script type="module" src="https://cdn.quiltt.io/vite/connector/application.js"></script>
      </head><body></body></html>`

      fetchSpy.mockImplementation((input, init) => {
        if (init?.method === 'HEAD') {
          const status = String(input) === failingAsset ? 404 : 200
          return Promise.resolve(new Response(null, { status }))
        }
        return Promise.resolve(
          new Response(html, { status: 200, headers: { 'Content-Type': 'text/html' } })
        )
      })

      const result = await checkConnectorUrl('http://test.com', mockErrorReporter)

      expect(result.checked).toBe(true)
      expect(result.errorCode).toBe('asset_load_failed')
      expect(result.statusCode).toBe(404)
      expect(result.failedUrl).toBe(failingAsset)
      expect(mockErrorReporter.notify).toHaveBeenCalledWith(
        expect.any(Error),
        expect.objectContaining({ errorCode: 'asset_load_failed', failedUrl: failingAsset })
      )
    })
  })

  describe('OAuth Handling', () => {
    it('should handle OAuth redirection', async () => {
      const url = new URL('https://oauth.test.com/callback')
      await handleOAuthUrl(url)
      expect(Linking.openURL).toHaveBeenCalledWith(url.toString())
    })
  })

  describe('QuilttConnectorHandle - handleOAuthCallback', () => {
    let mockInjectJavaScript: any

    beforeEach(() => {
      capturedWebViewProps = null
      capturedWebViewRef = null
      mockInjectJavaScript = vi.fn()
    })

    it('should expose handleOAuthCallback method via ref', async () => {
      fetchSpy.mockResolvedValue(createMockResponse(200, { ok: true }))

      const ref = createRef<QuilttConnectorHandle>()
      render(<QuilttConnector {...defaultProps} ref={ref} />)

      await waitFor(() => {
        expect(capturedWebViewProps).toBeTruthy()
      })

      // Verify ref is accessible and method exists
      expect(ref.current).toBeTruthy()
      expect(typeof ref.current?.handleOAuthCallback).toBe('function')
    })

    it('should construct and inject correct JavaScript message with OAuth parameters', async () => {
      fetchSpy.mockResolvedValue(createMockResponse(200, { ok: true }))

      const ref = createRef<QuilttConnectorHandle>()

      render(<QuilttConnector {...defaultProps} ref={ref} />)

      //Wait for props to be captured and the webViewRef to be set
      await waitFor(() => {
        expect(capturedWebViewProps).toBeTruthy()
      })

      // Give React a moment to set the ref
      await waitFor(() => {
        expect(capturedWebViewRef).not.toBeNull()
      })

      // Mock the WebView instance and set it on the captured ref
      const mockWebView = { injectJavaScript: mockInjectJavaScript }

      // capturedWebViewRef is the ref object from useRef inside the component
      // We need to set its `current` property to our mock WebView
      if (capturedWebViewRef && typeof capturedWebViewRef === 'object') {
        ;(capturedWebViewRef as any).current = mockWebView
      }

      // Call handleOAuthCallback with a test URL containing OAuth parameters
      const callbackUrl =
        'https://oauth.test.com/callback?code=test-code&state=test-state&institution_id=test-bank'
      ref.current?.handleOAuthCallback(callbackUrl)

      // Verify injectJavaScript was called
      expect(mockInjectJavaScript).toHaveBeenCalled()

      // Get the injected script
      const injectedScript = mockInjectJavaScript.mock.calls[0][0]

      // Verify the script contains the expected structure
      expect(injectedScript).toContain('window.postMessage')
      expect(injectedScript).toContain('"source":"quiltt"')
      expect(injectedScript).toContain('"type":"OAuthCallback"')
      expect(injectedScript).toContain(callbackUrl)
      expect(injectedScript).toContain('"code":"test-code"')
      expect(injectedScript).toContain('"state":"test-state"')
      expect(injectedScript).toContain('"institution_id":"test-bank"')
    })

    it('should extract OAuth parameters correctly from callback URL', async () => {
      fetchSpy.mockResolvedValue(createMockResponse(200, { ok: true }))

      const ref = createRef<QuilttConnectorHandle>()

      render(<QuilttConnector {...defaultProps} ref={ref} />)

      await waitFor(() => {
        expect(capturedWebViewProps).toBeTruthy()
        expect(capturedWebViewRef).toBeTruthy()
      })

      const mockWebView = { injectJavaScript: mockInjectJavaScript }
      if (capturedWebViewRef && typeof capturedWebViewRef === 'object') {
        ;(capturedWebViewRef as any).current = mockWebView
      }

      // Test with multiple parameters
      const callbackUrl =
        'https://oauth.test.com/callback?code=abc123&state=xyz789&error=access_denied&error_description=User+cancelled'
      ref.current?.handleOAuthCallback(callbackUrl)

      const injectedScript = mockInjectJavaScript.mock.calls[0][0]

      // Verify all parameters are extracted
      expect(injectedScript).toContain('"code":"abc123"')
      expect(injectedScript).toContain('"state":"xyz789"')
      expect(injectedScript).toContain('"error":"access_denied"')
      // Note: URL searchParams automatically decodes parameters, so "User+cancelled" becomes "User cancelled"
      expect(injectedScript).toContain('"error_description":"User cancelled"')
    })

    it('should handle invalid URL gracefully', async () => {
      fetchSpy.mockResolvedValue(createMockResponse(200, { ok: true }))

      const ref = createRef<QuilttConnectorHandle>()
      const consoleErrorSpy = vi.spyOn(console, 'error').mockImplementation(() => {})

      render(<QuilttConnector {...defaultProps} ref={ref} />)

      await waitFor(() => {
        expect(capturedWebViewProps).toBeTruthy()
      })

      // Call with an invalid URL
      const invalidUrl = 'not-a-valid-url'

      // Should not throw
      expect(() => {
        ref.current?.handleOAuthCallback(invalidUrl)
      }).not.toThrow()

      // Should log error
      expect(consoleErrorSpy).toHaveBeenCalledWith(
        'Error handling OAuth callback:',
        expect.any(Error)
      )

      consoleErrorSpy.mockRestore()
    })

    it('should handle callback with no parameters', async () => {
      fetchSpy.mockResolvedValue(createMockResponse(200, { ok: true }))

      const ref = createRef<QuilttConnectorHandle>()

      render(<QuilttConnector {...defaultProps} ref={ref} />)

      await waitFor(() => {
        expect(capturedWebViewProps).toBeTruthy()
        expect(capturedWebViewRef).toBeTruthy()
      })

      const mockWebView = { injectJavaScript: mockInjectJavaScript }
      if (capturedWebViewRef && typeof capturedWebViewRef === 'object') {
        ;(capturedWebViewRef as any).current = mockWebView
      }

      // Call with URL with no parameters
      const callbackUrl = 'https://oauth.test.com/callback'
      ref.current?.handleOAuthCallback(callbackUrl)

      const injectedScript = mockInjectJavaScript.mock.calls[0][0]

      // Should still construct proper message with empty params
      expect(injectedScript).toContain('"source":"quiltt"')
      expect(injectedScript).toContain('"type":"OAuthCallback"')
      expect(injectedScript).toContain(callbackUrl)
      expect(injectedScript).toContain('"params":{}')
    })

    it('should handle special characters in OAuth parameters', async () => {
      fetchSpy.mockResolvedValue(createMockResponse(200, { ok: true }))

      const ref = createRef<QuilttConnectorHandle>()

      render(<QuilttConnector {...defaultProps} ref={ref} />)

      await waitFor(() => {
        expect(capturedWebViewProps).toBeTruthy()
        expect(capturedWebViewRef).toBeTruthy()
      })

      const mockWebView = { injectJavaScript: mockInjectJavaScript }
      if (capturedWebViewRef && typeof capturedWebViewRef === 'object') {
        ;(capturedWebViewRef as any).current = mockWebView
      }

      // Test with special characters that need encoding
      const callbackUrl = 'https://oauth.test.com/callback?message=Hello%20World&special=%26%3D%3F'
      ref.current?.handleOAuthCallback(callbackUrl)

      const injectedScript = mockInjectJavaScript.mock.calls[0][0]

      // Verify parameters are included
      // Note: URL searchParams automatically decodes parameters
      expect(injectedScript).toContain('"message":"Hello World"')
      expect(injectedScript).toContain('"special":"&=?"')
    })

    it('should log success message when injecting JavaScript', async () => {
      fetchSpy.mockResolvedValue(createMockResponse(200, { ok: true }))

      const ref = createRef<QuilttConnectorHandle>()
      const consoleLogSpy = vi.spyOn(console, 'log').mockImplementation(() => {})

      render(<QuilttConnector {...defaultProps} ref={ref} />)

      await waitFor(() => {
        expect(capturedWebViewProps).toBeTruthy()
        expect(capturedWebViewRef).toBeTruthy()
      })

      const mockWebView = { injectJavaScript: mockInjectJavaScript }
      if (capturedWebViewRef && typeof capturedWebViewRef === 'object') {
        ;(capturedWebViewRef as any).current = mockWebView
      }

      const callbackUrl = 'https://oauth.test.com/callback?code=test'
      ref.current?.handleOAuthCallback(callbackUrl)

      // Verify the injected script contains success logging
      const injectedScript = mockInjectJavaScript.mock.calls[0][0]
      expect(injectedScript).toContain("console.log('OAuth callback message sent to connector')")

      consoleLogSpy.mockRestore()
    })
  })

  describe('Event Handling via requestHandler', () => {
    let mockInjectJavaScript: any

    beforeEach(() => {
      capturedWebViewProps = null
      capturedWebViewRef = null
      mockInjectJavaScript = vi.fn()
    })

    it('should handle ExitAbort event', async () => {
      fetchSpy.mockResolvedValue(createMockResponse(200, { ok: true }))

      const onExitAbort = vi.fn()
      const onExit = vi.fn()
      const onEvent = vi.fn()

      render(
        <QuilttConnector
          {...defaultProps}
          onExitAbort={onExitAbort}
          onExit={onExit}
          onEvent={onEvent}
        />
      )

      await waitFor(() => {
        expect(capturedWebViewProps).toBeTruthy()
        expect(capturedWebViewProps.onShouldStartLoadWithRequest).toBeDefined()
      })

      // Mock the WebView ref and injectJavaScript
      const mockWebView = { injectJavaScript: mockInjectJavaScript }
      if (capturedWebViewRef && typeof capturedWebViewRef === 'object') {
        ;(capturedWebViewRef as any).current = mockWebView
      }

      const requestHandler = capturedWebViewProps.onShouldStartLoadWithRequest

      // Simulate ExitAbort event
      const result = requestHandler({
        url: 'quilttconnector://ExitAbort?connectorId=test-connector',
      })

      // Should return false (not render)
      expect(result).toBe(false)

      // Wait for requestAnimationFrame callback
      await waitFor(() => {
        expect(onExitAbort).toHaveBeenCalledWith({ connectorId: 'test-connector' })
        expect(onExit).toHaveBeenCalledWith(ConnectorSDKEventType.ExitAbort, {
          connectorId: 'test-connector',
        })
        expect(onEvent).toHaveBeenCalledWith(ConnectorSDKEventType.ExitAbort, {
          connectorId: 'test-connector',
        })
        // Should clear localStorage
        expect(mockInjectJavaScript).toHaveBeenCalledWith('localStorage.clear();')
      })
    })

    it('should handle ExitError event', async () => {
      fetchSpy.mockResolvedValue(createMockResponse(200, { ok: true }))

      const onExitError = vi.fn()
      const onExit = vi.fn()
      const onEvent = vi.fn()

      render(
        <QuilttConnector
          {...defaultProps}
          onExitError={onExitError}
          onExit={onExit}
          onEvent={onEvent}
        />
      )

      await waitFor(() => {
        expect(capturedWebViewProps).toBeTruthy()
      })

      // Mock the WebView ref
      const mockWebView = { injectJavaScript: mockInjectJavaScript }
      if (capturedWebViewRef && typeof capturedWebViewRef === 'object') {
        ;(capturedWebViewRef as any).current = mockWebView
      }

      const requestHandler = capturedWebViewProps.onShouldStartLoadWithRequest

      const result = requestHandler({
        url: 'quilttconnector://ExitError?connectorId=test-connector',
      })

      expect(result).toBe(false)

      await waitFor(() => {
        expect(onExitError).toHaveBeenCalledWith({ connectorId: 'test-connector' })
        expect(onExit).toHaveBeenCalledWith(ConnectorSDKEventType.ExitError, {
          connectorId: 'test-connector',
        })
        expect(onEvent).toHaveBeenCalledWith(ConnectorSDKEventType.ExitError, {
          connectorId: 'test-connector',
        })
        expect(mockInjectJavaScript).toHaveBeenCalledWith('localStorage.clear();')
      })
    })

    it('should handle ExitSuccess event', async () => {
      fetchSpy.mockResolvedValue(createMockResponse(200, { ok: true }))

      const onExitSuccess = vi.fn()
      const onExit = vi.fn()
      const onEvent = vi.fn()

      render(
        <QuilttConnector
          {...defaultProps}
          onExitSuccess={onExitSuccess}
          onExit={onExit}
          onEvent={onEvent}
        />
      )

      await waitFor(() => {
        expect(capturedWebViewProps).toBeTruthy()
      })

      const mockWebView = { injectJavaScript: mockInjectJavaScript }
      if (capturedWebViewRef && typeof capturedWebViewRef === 'object') {
        ;(capturedWebViewRef as any).current = mockWebView
      }

      const requestHandler = capturedWebViewProps.onShouldStartLoadWithRequest

      const result = requestHandler({
        url: 'quilttconnector://ExitSuccess?connectionId=conn-123&profileId=prof-456',
      })

      expect(result).toBe(false)

      await waitFor(() => {
        expect(onExitSuccess).toHaveBeenCalledWith({
          connectorId: 'test-connector',
          connectionId: 'conn-123',
          profileId: 'prof-456',
        })
        expect(onExit).toHaveBeenCalledWith(ConnectorSDKEventType.ExitSuccess, {
          connectorId: 'test-connector',
          connectionId: 'conn-123',
          profileId: 'prof-456',
        })
        expect(mockInjectJavaScript).toHaveBeenCalledWith('localStorage.clear();')
      })
    })

    it('should treat Authenticate as a no-op', async () => {
      fetchSpy.mockResolvedValue(createMockResponse(200, { ok: true }))
      const consoleLogSpy = vi.spyOn(console, 'log').mockImplementation(() => {})
      const onEvent = vi.fn()
      const onExit = vi.fn()
      const onExitSuccess = vi.fn()
      const onExitAbort = vi.fn()
      const onExitError = vi.fn()

      render(
        <QuilttConnector
          {...defaultProps}
          onEvent={onEvent}
          onExit={onExit}
          onExitSuccess={onExitSuccess}
          onExitAbort={onExitAbort}
          onExitError={onExitError}
        />
      )

      await waitFor(() => {
        expect(capturedWebViewProps).toBeTruthy()
      })

      const requestHandler = capturedWebViewProps.onShouldStartLoadWithRequest

      const result = requestHandler({
        url: 'quilttconnector://Authenticate?profileId=prof-123',
      })

      expect(result).toBe(false)

      await waitFor(() => {
        expect(consoleLogSpy).toHaveBeenCalledWith('Event: Authenticate')
      })
      expect(onEvent).not.toHaveBeenCalled()
      expect(onExit).not.toHaveBeenCalled()
      expect(onExitSuccess).not.toHaveBeenCalled()
      expect(onExitAbort).not.toHaveBeenCalled()
      expect(onExitError).not.toHaveBeenCalled()

      consoleLogSpy.mockRestore()
    })

    it('should handle Navigate event with encoded URL', async () => {
      fetchSpy.mockResolvedValue(createMockResponse(200, { ok: true }))

      render(<QuilttConnector {...defaultProps} />)

      await waitFor(() => {
        expect(capturedWebViewProps).toBeTruthy()
      })

      const requestHandler = capturedWebViewProps.onShouldStartLoadWithRequest

      const navigateUrl = encodeURIComponent('https://oauth.example.com/callback?code=test123')
      const result = requestHandler({
        url: `quilttconnector://Navigate?url=${navigateUrl}`,
      })

      expect(result).toBe(false)

      await waitFor(() => {
        expect(Linking.openURL).toHaveBeenCalled()
      })
    })

    it('should handle Navigate event with a double-encoded URL', async () => {
      fetchSpy.mockResolvedValue(createMockResponse(200, { ok: true }))

      render(<QuilttConnector {...defaultProps} />)

      await waitFor(() => {
        expect(capturedWebViewProps).toBeTruthy()
      })

      const requestHandler = capturedWebViewProps.onShouldStartLoadWithRequest

      const result = requestHandler({
        url: 'quilttconnector://Navigate?url=https%253A%252F%252Foauth.example.com%252Fcallback',
      })

      expect(result).toBe(false)

      await waitFor(() => {
        expect(Linking.openURL).toHaveBeenCalledWith('https://oauth.example.com/callback')
      })
    })

    it('should handle Navigate event with non-encoded URL', async () => {
      fetchSpy.mockResolvedValue(createMockResponse(200, { ok: true }))

      render(<QuilttConnector {...defaultProps} />)

      await waitFor(() => {
        expect(capturedWebViewProps).toBeTruthy()
      })

      const requestHandler = capturedWebViewProps.onShouldStartLoadWithRequest

      const result = requestHandler({
        url: 'quilttconnector://Navigate?url=https://oauth.example.com/callback',
      })

      expect(result).toBe(false)

      await waitFor(() => {
        expect(Linking.openURL).toHaveBeenCalled()
      })
    })

    it('should exit with an error when Navigate arrives without an app launcher URL', async () => {
      fetchSpy.mockResolvedValue(createMockResponse(200, { ok: true }))
      const consoleErrorSpy = vi.spyOn(console, 'error').mockImplementation(() => {})

      const onExitError = vi.fn()
      const onExit = vi.fn()
      const onEvent = vi.fn()
      const { appLauncherUrl: _appLauncherUrl, ...props } = defaultProps

      render(
        <QuilttConnector {...props} onExitError={onExitError} onExit={onExit} onEvent={onEvent} />
      )

      await waitFor(() => {
        expect(capturedWebViewProps).toBeTruthy()
      })

      const requestHandler = capturedWebViewProps.onShouldStartLoadWithRequest

      const result = requestHandler({
        url: 'quilttconnector://Navigate?url=https%3A%2F%2Foauth.example.com%2Fcallback',
      })

      expect(result).toBe(false)
      expect(Linking.openURL).not.toHaveBeenCalled()

      await waitFor(() => {
        expect(consoleErrorSpy).toHaveBeenCalledWith(
          'OAuth redirect requires `appLauncherUrl` to be configured.'
        )
        expect(onExitError).toHaveBeenCalledWith({ connectorId: 'test-connector' })
        expect(onExit).toHaveBeenCalledWith(ConnectorSDKEventType.ExitError, {
          connectorId: 'test-connector',
        })
        expect(onEvent).toHaveBeenCalledWith(ConnectorSDKEventType.ExitError, {
          connectorId: 'test-connector',
        })
      })

      consoleErrorSpy.mockRestore()
    })

    it('should report an exit error when a Navigate URL cannot be decoded or opened', async () => {
      fetchSpy.mockResolvedValue(createMockResponse(200, { ok: true }))
      const consoleErrorSpy = vi.spyOn(console, 'error').mockImplementation(() => {})
      vi.mocked(Linking.openURL).mockRejectedValue(new Error('Cannot open'))

      const onExitError = vi.fn()
      const onExit = vi.fn()
      const onEvent = vi.fn()

      render(
        <QuilttConnector
          {...defaultProps}
          onExitError={onExitError}
          onExit={onExit}
          onEvent={onEvent}
        />
      )

      await waitFor(() => {
        expect(capturedWebViewProps).toBeTruthy()
      })

      const requestHandler = capturedWebViewProps.onShouldStartLoadWithRequest

      const result = requestHandler({
        url: 'quilttconnector://Navigate?url=%25E0%25A4%25A',
      })

      expect(result).toBe(false)

      await waitFor(() => {
        expect(consoleErrorSpy).toHaveBeenCalledWith('Navigate URL decoding failed, using original')
        expect(onExitError).toHaveBeenCalledWith({ connectorId: 'test-connector' })
        expect(onExit).toHaveBeenCalledWith(ConnectorSDKEventType.ExitError, {
          connectorId: 'test-connector',
        })
        expect(onEvent).toHaveBeenCalledWith(ConnectorSDKEventType.ExitError, {
          connectorId: 'test-connector',
        })
      })

      consoleErrorSpy.mockRestore()
    })

    it('should let URLs that are not connector events load in the WebView', async () => {
      fetchSpy.mockResolvedValue(createMockResponse(200, { ok: true }))

      render(<QuilttConnector {...defaultProps} />)

      await waitFor(() => {
        expect(capturedWebViewProps).toBeTruthy()
      })

      const result = capturedWebViewProps.onShouldStartLoadWithRequest({
        url: 'https://example.com/page',
      })

      expect(result).toBe(true)
      expect(Linking.openURL).not.toHaveBeenCalled()
    })

    it('should handle Navigate event with missing URL parameter', async () => {
      fetchSpy.mockResolvedValue(createMockResponse(200, { ok: true }))
      const consoleErrorSpy = vi.spyOn(console, 'error').mockImplementation(() => {})

      render(<QuilttConnector {...defaultProps} />)

      await waitFor(() => {
        expect(capturedWebViewProps).toBeTruthy()
      })

      const requestHandler = capturedWebViewProps.onShouldStartLoadWithRequest

      const result = requestHandler({
        url: 'quilttconnector://Navigate',
      })

      expect(result).toBe(false)

      await waitFor(() => {
        expect(consoleErrorSpy).toHaveBeenCalledWith('Navigate URL missing from request')
      })

      consoleErrorSpy.mockRestore()
    })

    it('should handle unhandled event types', async () => {
      fetchSpy.mockResolvedValue(createMockResponse(200, { ok: true }))
      const consoleLogSpy = vi.spyOn(console, 'log').mockImplementation(() => {})

      render(<QuilttConnector {...defaultProps} />)

      await waitFor(() => {
        expect(capturedWebViewProps).toBeTruthy()
      })

      const requestHandler = capturedWebViewProps.onShouldStartLoadWithRequest

      const result = requestHandler({
        url: 'quilttconnector://UnknownEvent?connectorId=test-connector',
      })

      expect(result).toBe(false)

      await waitFor(() => {
        expect(consoleLogSpy).toHaveBeenCalledWith('Unhandled event: UnknownEvent')
      })

      consoleLogSpy.mockRestore()
    })

    it('should parse metadata with profileId, connectionId, and connectorSession', async () => {
      fetchSpy.mockResolvedValue(createMockResponse(200, { ok: true }))

      const onLoad = vi.fn()

      render(<QuilttConnector {...defaultProps} onLoad={onLoad} />)

      await waitFor(() => {
        expect(capturedWebViewProps).toBeTruthy()
      })

      const mockWebView = { injectJavaScript: mockInjectJavaScript }
      if (capturedWebViewRef && typeof capturedWebViewRef === 'object') {
        ;(capturedWebViewRef as any).current = mockWebView
      }

      const requestHandler = capturedWebViewProps.onShouldStartLoadWithRequest

      const result = requestHandler({
        url: 'quilttconnector://Load?profileId=prof-123&connectionId=conn-456&connectorSession=session-789',
      })

      expect(result).toBe(false)

      await waitFor(() => {
        expect(onLoad).toHaveBeenCalledWith({
          connectorId: 'test-connector',
          profileId: 'prof-123',
          connectionId: 'conn-456',
          connectorSession: { id: 'session-789' },
        })
      })
    })
  })

  describe('onLoadEnd callback', () => {
    let mockInjectJavaScript: any

    beforeEach(() => {
      capturedWebViewProps = null
      capturedWebViewRef = null
      mockInjectJavaScript = vi.fn()
    })

    it('should inject header scroll disable script on iOS when onLoadEnd is called', async () => {
      Platform.OS = 'ios'
      fetchSpy.mockResolvedValue(createMockResponse(200, { ok: true }))

      render(<QuilttConnector {...defaultProps} />)

      await waitFor(() => {
        expect(capturedWebViewProps).toBeTruthy()
        expect(capturedWebViewProps.onLoadEnd).toBeDefined()
      })

      // Mock the WebView ref
      const mockWebView = { injectJavaScript: mockInjectJavaScript }
      if (capturedWebViewRef && typeof capturedWebViewRef === 'object') {
        ;(capturedWebViewRef as any).current = mockWebView
      }

      // Call onLoadEnd
      capturedWebViewProps.onLoadEnd()

      // Verify that JavaScript was injected to disable header scrolling
      expect(mockInjectJavaScript).toHaveBeenCalledWith(
        expect.stringContaining("header.style.position = 'fixed'")
      )
      expect(mockInjectJavaScript).toHaveBeenCalledWith(
        expect.stringContaining("header.style.top = '0'")
      )
      expect(mockInjectJavaScript).toHaveBeenCalledWith(
        expect.stringContaining("header.style.zIndex = '1000'")
      )
    })

    it('should not inject header scroll script on Android when onLoadEnd is called', async () => {
      Platform.OS = 'android'
      fetchSpy.mockResolvedValue(createMockResponse(200, { ok: true }))

      render(<QuilttConnector {...defaultProps} />)

      await waitFor(() => {
        expect(capturedWebViewProps).toBeTruthy()
        expect(capturedWebViewProps.onLoadEnd).toBeDefined()
      })

      // Mock the WebView ref
      const mockWebView = { injectJavaScript: mockInjectJavaScript }
      if (capturedWebViewRef && typeof capturedWebViewRef === 'object') {
        ;(capturedWebViewRef as any).current = mockWebView
      }

      // Call onLoadEnd
      capturedWebViewProps.onLoadEnd()

      // Verify that JavaScript was NOT injected on Android
      expect(mockInjectJavaScript).not.toHaveBeenCalled()
    })
  })

  describe('Startup failure surfacing', () => {
    beforeEach(() => {
      Platform.OS = 'ios'
    })

    const waitForWebView = () =>
      waitFor(() => {
        expect(capturedWebViewProps).toBeTruthy()
      })

    const setWebViewRef = () => {
      const injectJavaScript = vi.fn()
      if (capturedWebViewRef && typeof capturedWebViewRef === 'object') {
        ;(capturedWebViewRef as any).current = { injectJavaScript }
      }
      return injectJavaScript
    }

    /**
     * Runs the injected startup monitor in a sandbox with a fake `window` so
     * its own listeners, URL trust checks, deduplication, and grace period are
     * exercised rather than simulated from the outside.
     */
    const runStartupMonitor = () => {
      const script = capturedWebViewProps.injectedJavaScriptBeforeContentLoaded as string
      const posted: Array<Record<string, any>> = []
      const timerDelays: number[] = []
      const timers: Array<() => void> = []
      const listeners = new Map<string, Array<(event: any) => void>>()

      const addEventListener = (type: string, handler: (event: any) => void) => {
        listeners.set(type, [...(listeners.get(type) ?? []), handler])
      }

      vm.runInNewContext(script, {
        window: {
          location: { href: 'https://test-connector.quiltt.app/?mode=webview' },
          addEventListener,
          setTimeout: (callback: () => void, ms: number) => {
            timerDelays.push(ms)
            timers.push(callback)
          },
          ReactNativeWebView: {
            postMessage: (data: string) => posted.push(JSON.parse(data)),
          },
        },
        document: { addEventListener },
        URL,
      })

      const dispatch = (type: string, event: unknown) => {
        for (const handler of listeners.get(type) ?? []) handler(event)
      }

      return {
        posted,
        timerDelays,
        dispatchResourceError: (target: Record<string, unknown>) => dispatch('error', { target }),
        dispatchPreloadError: (payload: Record<string, unknown>) =>
          dispatch('vite:preloadError', { payload }),
        runTimers: () => {
          for (const timer of timers.splice(0)) timer()
        },
      }
    }

    it('shows an error and notifies terminally when a declared asset is missing', async () => {
      mockConnectorDocument(FAILING_ASSET_URL)

      const onEvent = vi.fn()
      const onExit = vi.fn()
      const onExitError = vi.fn()
      const { getByText } = render(
        <QuilttConnector
          {...defaultProps}
          onEvent={onEvent}
          onExit={onExit}
          onExitError={onExitError}
        />
      )

      await waitFor(() => expect(getByText('Try again')).toBeTruthy(), { timeout: 3000 })

      const expectedMetadata = expect.objectContaining({
        connectorId: 'test-connector',
        error: expect.objectContaining({
          code: 'asset_load_failed',
          statusCode: 404,
          url: FAILING_ASSET_URL,
        }),
      })

      expect(onEvent).toHaveBeenCalledWith(ConnectorSDKEventType.ExitError, expectedMetadata)
      expect(onExit).toHaveBeenCalledWith(ConnectorSDKEventType.ExitError, expectedMetadata)
      expect(onExitError).toHaveBeenCalledWith(expectedMetadata)
    })

    it('re-runs preflight when the user retries a confirmed asset failure', async () => {
      mockConnectorDocument(FAILING_ASSET_URL)

      const { getByText, queryByTestId } = render(<QuilttConnector {...defaultProps} />)
      await waitFor(() => expect(getByText('Try again')).toBeTruthy(), { timeout: 3000 })

      mockConnectorDocument()
      fireEvent.press(getByText('Try again'))

      await waitFor(
        () => {
          expect(queryByTestId('error-screen')).toBeNull()
          expect(capturedWebViewProps).toBeTruthy()
        },
        { timeout: 3000 }
      )
    })

    it('surfaces a WebView load error and notifies on Exit', async () => {
      const onEvent = vi.fn()
      const onExit = vi.fn()
      const onExitError = vi.fn()
      const { getByText } = render(
        <QuilttConnector
          {...defaultProps}
          onEvent={onEvent}
          onExit={onExit}
          onExitError={onExitError}
        />
      )

      await waitForWebView()
      act(() => {
        capturedWebViewProps.onError({
          nativeEvent: {
            code: -1,
            description: 'The WebView failed to load.',
            url: 'https://test-connector.quiltt.app/',
          },
        })
      })

      await waitFor(() => expect(getByText('Exit')).toBeTruthy())

      expect(onEvent).toHaveBeenCalledWith(
        ConnectorSDKEventType.ExitError,
        expect.objectContaining({
          error: expect.objectContaining({
            code: 'webview_failed',
            message: 'The WebView failed to load.',
          }),
        })
      )
      expect(onExit).not.toHaveBeenCalled()

      fireEvent.press(getByText('Exit'))

      expect(onExit).toHaveBeenCalledWith(
        ConnectorSDKEventType.ExitError,
        expect.objectContaining({
          error: expect.objectContaining({ code: 'webview_failed' }),
        })
      )
      expect(onExitError).toHaveBeenCalledWith(
        expect.objectContaining({
          error: expect.objectContaining({ code: 'webview_failed' }),
        })
      )
    })

    it('surfaces a main-frame HTTP error', async () => {
      const onEvent = vi.fn()
      const { getByText } = render(<QuilttConnector {...defaultProps} onEvent={onEvent} />)

      await waitForWebView()
      act(() => {
        capturedWebViewProps.onHttpError({
          nativeEvent: {
            statusCode: 503,
            description: 'Service Unavailable',
            url: 'https://test-connector.quiltt.app/',
          },
        })
      })

      await waitFor(() => expect(getByText('Exit')).toBeTruthy())
      expect(onEvent).toHaveBeenCalledWith(
        ConnectorSDKEventType.ExitError,
        expect.objectContaining({
          error: expect.objectContaining({ code: 'webview_failed', statusCode: 503 }),
        })
      )
    })

    it('turns a pre-mount asset error reported by the page into a terminal ExitError', async () => {
      const onEvent = vi.fn()
      const onExit = vi.fn()
      const onExitError = vi.fn()
      const { getByText } = render(
        <QuilttConnector
          {...defaultProps}
          onEvent={onEvent}
          onExit={onExit}
          onExitError={onExitError}
        />
      )

      await waitForWebView()
      const assetUrl = 'https://cdn.quiltt.io/vite/assets/chunk-missing.js'

      act(() => {
        capturedWebViewProps.onMessage({
          nativeEvent: {
            url: CONNECTOR_DOCUMENT_URL,
            data: JSON.stringify({
              source: 'quiltt',
              type: 'startup_error',
              code: 'asset_load_failed',
              url: assetUrl,
              message: 'A required Connector asset could not be loaded.',
            }),
          },
        })
      })

      await waitFor(() => expect(getByText('Try again')).toBeTruthy())

      const expectedMetadata = expect.objectContaining({
        error: expect.objectContaining({ code: 'asset_load_failed', url: assetUrl }),
      })
      expect(onEvent).toHaveBeenCalledWith(ConnectorSDKEventType.ExitError, expectedMetadata)
      expect(onExit).toHaveBeenCalledWith(ConnectorSDKEventType.ExitError, expectedMetadata)
      expect(onExitError).toHaveBeenCalledWith(expectedMetadata)
    })

    it.each([
      [
        'feature_not_enabled',
        'feature_not_enabled',
        'The requested institution requires a feature that is not enabled.',
      ],
      [
        'institution_unresolvable',
        'institution_unresolvable',
        'The requested institution could not be found.',
      ],
      ['future_code', 'future_code', 'The Connector could not open the requested institution.'],
    ])(
      'surfaces ExitError errorCode %s as metadata.error',
      async (errorCode, expected, message) => {
        const onExitError = vi.fn()
        render(<QuilttConnector {...defaultProps} onExitError={onExitError} />)

        await waitForWebView()

        act(() => {
          capturedWebViewProps.onShouldStartLoadWithRequest({
            url: `quilttconnector://ExitError?errorCode=${errorCode}`,
          })
        })

        await waitFor(() =>
          expect(onExitError).toHaveBeenCalledWith(
            expect.objectContaining({ error: expect.objectContaining({ code: expected, message }) })
          )
        )
      }
    )

    it('prefers a startup reason over errorCode', async () => {
      const onExitError = vi.fn()
      render(<QuilttConnector {...defaultProps} onExitError={onExitError} />)

      await waitForWebView()

      act(() => {
        capturedWebViewProps.onShouldStartLoadWithRequest({
          url: 'quilttconnector://ExitError?reason=startup_timeout&errorCode=feature_not_enabled',
        })
      })

      await waitFor(() =>
        expect(onExitError).toHaveBeenCalledWith(
          expect.objectContaining({
            error: expect.objectContaining({
              code: 'startup_timeout',
              message: 'The Connector did not finish loading.',
            }),
          })
        )
      )
    })

    it('turns a platform-sent asset ExitError into a terminal failure with metadata', async () => {
      const onEvent = vi.fn()
      const onExit = vi.fn()
      const onExitError = vi.fn()
      const { getByText } = render(
        <QuilttConnector
          {...defaultProps}
          onEvent={onEvent}
          onExit={onExit}
          onExitError={onExitError}
        />
      )

      await waitForWebView()
      const assetUrl = 'https://cdn.quiltt.io/vite/assets/chunk-missing.js'

      act(() => {
        capturedWebViewProps.onShouldStartLoadWithRequest({
          url: `quilttconnector://ExitError?reason=asset_load_failed&url=${encodeURIComponent(assetUrl)}`,
        })
      })

      await waitFor(() => expect(getByText('Try again')).toBeTruthy())

      const expectedMetadata = expect.objectContaining({
        connectorId: 'test-connector',
        error: expect.objectContaining({ code: 'asset_load_failed', url: assetUrl }),
      })
      expect(onEvent).toHaveBeenCalledWith(ConnectorSDKEventType.ExitError, expectedMetadata)
      expect(onExit).toHaveBeenCalledWith(ConnectorSDKEventType.ExitError, expectedMetadata)
      expect(onExitError).toHaveBeenCalledWith(expectedMetadata)
    })

    it('drops an untrusted URL from a platform-sent ExitError', async () => {
      const onExitError = vi.fn()
      const { getByText } = render(<QuilttConnector {...defaultProps} onExitError={onExitError} />)

      await waitForWebView()

      // Any page in the WebView can navigate to a `quilttconnector://` URL, so
      // the connection it reports is attacker-controlled.
      act(() => {
        capturedWebViewProps.onShouldStartLoadWithRequest({
          url: `quilttconnector://ExitError?reason=asset_load_failed&url=${encodeURIComponent('https://attacker.example/payload')}`,
        })
      })

      await waitFor(() => expect(getByText('Try again')).toBeTruthy())

      const [metadata] = onExitError.mock.calls[0]
      expect(metadata.error).toMatchObject({
        code: 'asset_load_failed',
        message: 'A required Connector asset could not be loaded.',
      })
      expect(metadata.error.url).toBeUndefined()
    })

    it('ignores an iOS bridge event while a page that is not the Connector is on screen', async () => {
      const onExitError = vi.fn()
      render(<QuilttConnector {...defaultProps} onExitError={onExitError} />)

      await waitForWebView()

      act(() => {
        capturedWebViewProps.onLoadStart({ nativeEvent: { url: 'https://plaid.example/oauth' } })
      })
      act(() => {
        capturedWebViewProps.onLoadEnd({
          nativeEvent: {
            url: 'https://plaid.example/oauth',
            loading: false,
            title: '',
            canGoBack: false,
            canGoForward: false,
            lockIdentifier: 0,
          },
        })
      })

      act(() => {
        capturedWebViewProps.onShouldStartLoadWithRequest(
          iosRequest('quilttconnector://ExitError?reason=asset_load_failed')
        )
      })

      await new Promise((resolve) => setTimeout(resolve, 50))
      expect(onExitError).not.toHaveBeenCalled()
    })

    it('ignores a bridge event once a non-Connector document has committed', async () => {
      const onExitSuccess = vi.fn()
      render(<QuilttConnector {...defaultProps} onExitSuccess={onExitSuccess} />)

      await waitForWebView()

      // Android reports no initiating document, so the committed page is the
      // only sender signal available.
      act(() => {
        capturedWebViewProps.onLoadEnd({
          nativeEvent: {
            url: 'https://plaid.example/oauth',
            loading: false,
            title: '',
            canGoBack: false,
            canGoForward: false,
            lockIdentifier: 0,
          },
        })
      })

      act(() => {
        capturedWebViewProps.onShouldStartLoadWithRequest({
          url: 'quilttconnector://ExitSuccess?connectionId=abc',
        })
      })

      await new Promise((resolve) => setTimeout(resolve, 50))
      expect(onExitSuccess).not.toHaveBeenCalled()
    })

    it('accepts a bridge event once the Connector document has committed', async () => {
      const onExitSuccess = vi.fn()
      render(<QuilttConnector {...defaultProps} onExitSuccess={onExitSuccess} />)

      await waitForWebView()

      act(() => {
        capturedWebViewProps.onLoadEnd({
          nativeEvent: {
            url: CONNECTOR_DOCUMENT_URL,
            loading: false,
            title: '',
            canGoBack: false,
            canGoForward: false,
            lockIdentifier: 0,
          },
        })
      })

      act(() => {
        capturedWebViewProps.onShouldStartLoadWithRequest({
          url: 'quilttconnector://ExitSuccess?connectionId=abc',
        })
      })

      await waitFor(() =>
        expect(onExitSuccess).toHaveBeenCalledWith({
          connectorId: 'test-connector',
          connectionId: 'abc',
        })
      )
    })

    it('accepts iOS bridge events from the Connector', async () => {
      const onLoad = vi.fn()
      const onExitAbort = vi.fn()
      render(<QuilttConnector {...defaultProps} onLoad={onLoad} onExitAbort={onExitAbort} />)

      await waitForWebView()

      act(() => {
        capturedWebViewProps.onShouldStartLoadWithRequest(iosRequest('quilttconnector://Load'))
      })
      await waitFor(() =>
        expect(onLoad).toHaveBeenCalledWith(
          expect.objectContaining({ connectorId: 'test-connector' })
        )
      )

      act(() => {
        capturedWebViewProps.onShouldStartLoadWithRequest(iosRequest('quilttconnector://ExitAbort'))
      })
      await waitFor(() =>
        expect(onExitAbort).toHaveBeenCalledWith({ connectorId: 'test-connector' })
      )
    })

    it('accepts an iOS ExitSuccess once the Connector document has committed', async () => {
      const onExitSuccess = vi.fn()
      render(<QuilttConnector {...defaultProps} onExitSuccess={onExitSuccess} />)

      await waitForWebView()

      act(() => {
        capturedWebViewProps.onLoadStart({ nativeEvent: { url: CONNECTOR_DOCUMENT_URL } })
      })
      act(() => {
        capturedWebViewProps.onLoadEnd({
          nativeEvent: {
            url: CONNECTOR_DOCUMENT_URL,
            loading: false,
            title: '',
            canGoBack: false,
            canGoForward: false,
            lockIdentifier: 0,
          },
        })
      })

      act(() => {
        capturedWebViewProps.onShouldStartLoadWithRequest(
          iosRequest('quilttconnector://ExitSuccess?connectionId=abc')
        )
      })

      await waitFor(() =>
        expect(onExitSuccess).toHaveBeenCalledWith({
          connectorId: 'test-connector',
          connectionId: 'abc',
        })
      )
    })

    const optionsScripts = (injectJavaScript: ReturnType<typeof vi.fn>) =>
      injectJavaScript.mock.calls
        .map(([script]) => String(script))
        .filter((script) => script.includes('"type":"Options"'))

    const runOptionsScript = (script: string, origin: string) => {
      const posted: Array<Record<string, unknown>> = []

      vm.runInNewContext(script, {
        window: {
          location: { origin },
          postMessage: (options: Record<string, unknown>) => posted.push(options),
        },
      })

      return posted
    }

    it('does not hand the session to a page that has not committed', async () => {
      const onLoad = vi.fn()
      render(<QuilttConnector {...defaultProps} onLoad={onLoad} />)

      await waitForWebView()
      const injectJavaScript = setWebViewRef()

      // A page the Connector navigated to runs scripts before it commits, so it
      // must not be able to ask for the session.
      act(() => {
        capturedWebViewProps.onLoadStart({
          nativeEvent: { url: 'https://plaid.example/oauth' },
        })
      })
      act(() => {
        capturedWebViewProps.onShouldStartLoadWithRequest({
          url: 'quilttconnector://Load?connectorId=test-connector',
        })
      })

      act(() => {
        capturedWebViewProps.onLoadEnd({
          nativeEvent: {
            url: 'https://plaid.example/oauth',
            loading: false,
            title: '',
            canGoBack: false,
            canGoForward: false,
            lockIdentifier: 0,
          },
        })
      })
      await new Promise((resolve) => setTimeout(resolve, 50))

      // The host is never told the Connector loaded.
      expect(onLoad).not.toHaveBeenCalled()

      // The script does run on whichever page is on screen, but refuses an
      // off-origin document.
      const scripts = optionsScripts(injectJavaScript)
      expect(scripts.length).toBeGreaterThan(0)
      for (const script of scripts) {
        expect(runOptionsScript(script, 'https://plaid.example')).toEqual([])
      }
    })

    it('does not trust a handshake while a navigation is in flight', async () => {
      const onLoad = vi.fn()
      render(<QuilttConnector {...defaultProps} onLoad={onLoad} />)

      await waitForWebView()
      setWebViewRef()

      // A third-party page has committed.
      act(() => {
        capturedWebViewProps.onLoadEnd({
          nativeEvent: {
            url: 'https://plaid.example/oauth',
            loading: false,
            title: '',
            canGoBack: false,
            canGoForward: false,
            lockIdentifier: 0,
          },
        })
      })

      // It starts a navigation to the Connector origin and keeps firing the
      // handshake while that navigation is still in flight.
      act(() => {
        capturedWebViewProps.onLoadStart({
          nativeEvent: { url: CONNECTOR_DOCUMENT_URL },
        })
      })
      act(() => {
        capturedWebViewProps.onShouldStartLoadWithRequest({
          url: 'quilttconnector://Load?connectorId=test-connector',
        })
      })
      await new Promise((resolve) => setTimeout(resolve, 50))

      expect(onLoad).not.toHaveBeenCalled()
    })

    it('does not replay an exit from a sender it could not confirm', async () => {
      const onExitSuccess = vi.fn()
      render(<QuilttConnector {...defaultProps} onExitSuccess={onExitSuccess} />)

      await waitForWebView()
      setWebViewRef()

      // A page the WebView is showing queues a forged exit and then points the
      // frame back at the Connector, so the commit that follows is not proof of
      // who sent the event.
      act(() => {
        capturedWebViewProps.onLoadStart({
          nativeEvent: { url: 'https://plaid.example/oauth' },
        })
      })
      act(() => {
        capturedWebViewProps.onShouldStartLoadWithRequest({
          url: 'quilttconnector://ExitSuccess?connectionId=forged',
        })
      })
      act(() => {
        capturedWebViewProps.onLoadEnd({
          nativeEvent: {
            url: CONNECTOR_DOCUMENT_URL,
            loading: false,
            title: '',
            canGoBack: false,
            canGoForward: false,
            lockIdentifier: 0,
          },
        })
      })
      await new Promise((resolve) => setTimeout(resolve, 50))

      expect(onExitSuccess).not.toHaveBeenCalled()
    })

    it('still surfaces an early asset failure reported by the page', async () => {
      const onExitError = vi.fn()
      const { getByText } = render(<QuilttConnector {...defaultProps} onExitError={onExitError} />)

      await waitForWebView()
      const assetUrl = 'https://cdn.quiltt.io/vite/assets/chunk-missing.js'

      // The message bridge carries the posting document's origin, so a failure
      // that arrives before the load event is still attributable.
      act(() => {
        capturedWebViewProps.onLoadStart({
          nativeEvent: { url: CONNECTOR_DOCUMENT_URL },
        })
      })
      act(() => {
        capturedWebViewProps.onMessage({
          nativeEvent: {
            url: CONNECTOR_DOCUMENT_URL,
            data: JSON.stringify({
              source: 'quiltt',
              type: 'startup_error',
              code: 'asset_load_failed',
              url: assetUrl,
              message: 'A required Connector asset could not be loaded.',
            }),
          },
        })
      })

      await waitFor(() => expect(getByText('Try again')).toBeTruthy())
      expect(onExitError).toHaveBeenCalledWith(
        expect.objectContaining({
          error: expect.objectContaining({ code: 'asset_load_failed', url: assetUrl }),
        })
      )
    })

    it('keeps failure detection armed after replaying a held handshake', async () => {
      const onEvent = vi.fn()
      const { getByText } = render(<QuilttConnector {...defaultProps} onEvent={onEvent} />)

      await waitForWebView()
      setWebViewRef()

      act(() => {
        capturedWebViewProps.onLoadStart({
          nativeEvent: { url: 'https://plaid.example/oauth' },
        })
      })
      act(() => {
        capturedWebViewProps.onShouldStartLoadWithRequest({
          url: 'quilttconnector://Load?connectorId=test-connector',
        })
      })
      act(() => {
        capturedWebViewProps.onLoadEnd({
          nativeEvent: {
            url: CONNECTOR_DOCUMENT_URL,
            loading: false,
            title: '',
            canGoBack: false,
            canGoForward: false,
            lockIdentifier: 0,
          },
        })
      })
      onEvent.mockClear()

      // The held handshake only proves the document committed, so a real
      // failure after it must still surface.
      act(() => {
        capturedWebViewProps.onHttpError({
          nativeEvent: {
            statusCode: 503,
            description: 'Service Unavailable',
            url: 'https://test-connector.quiltt.app/',
          },
        })
      })

      await waitFor(() => expect(getByText('Exit')).toBeTruthy())
      expect(onEvent).toHaveBeenCalledWith(
        ConnectorSDKEventType.ExitError,
        expect.objectContaining({
          error: expect.objectContaining({ code: 'webview_failed', statusCode: 503 }),
        })
      )
    })

    it('clears the timeout screen when a held handshake commits', async () => {
      const onLoad = vi.fn()
      const { getByText, queryByTestId } = render(
        <QuilttConnector {...defaultProps} onLoad={onLoad} startupTimeoutMs={50} />
      )

      await waitForWebView()
      await waitFor(() => expect(getByText('Exit')).toBeTruthy(), { timeout: 2000 })
      setWebViewRef()

      // The genuine handshake arrived while the initial navigation was still in
      // flight, so it was held until the document committed.
      act(() => {
        capturedWebViewProps.onLoadStart({
          nativeEvent: { url: CONNECTOR_DOCUMENT_URL },
        })
      })
      act(() => {
        capturedWebViewProps.onShouldStartLoadWithRequest({
          url: 'quilttconnector://Load?connectorId=test-connector',
        })
      })
      act(() => {
        capturedWebViewProps.onLoadEnd({
          nativeEvent: {
            url: CONNECTOR_DOCUMENT_URL,
            loading: false,
            title: '',
            canGoBack: false,
            canGoForward: false,
            lockIdentifier: 0,
          },
        })
      })

      await waitFor(() => expect(onLoad).toHaveBeenCalled())
      expect(queryByTestId('error-screen')).toBeNull()
    })

    it('delivers the session once the Connector commits after a redirect', async () => {
      const onLoad = vi.fn()
      render(<QuilttConnector {...defaultProps} onLoad={onLoad} />)

      await waitForWebView()
      const injectJavaScript = setWebViewRef()

      // The handshake arrives while the page that is still loading is the
      // previous one (a redirect chain back to the Connector).
      act(() => {
        capturedWebViewProps.onLoadStart({
          nativeEvent: { url: 'https://plaid.example/oauth' },
        })
      })
      act(() => {
        capturedWebViewProps.onShouldStartLoadWithRequest({
          url: 'quilttconnector://Load?connectorId=test-connector',
        })
      })

      await new Promise((resolve) => setTimeout(resolve, 50))
      expect(onLoad).not.toHaveBeenCalled()

      act(() => {
        capturedWebViewProps.onLoadEnd({
          nativeEvent: {
            url: CONNECTOR_DOCUMENT_URL,
            loading: false,
            title: '',
            canGoBack: false,
            canGoForward: false,
            lockIdentifier: 0,
          },
        })
      })

      await waitFor(() => expect(onLoad).toHaveBeenCalled())
      const delivered = runOptionsScript(
        optionsScripts(injectJavaScript).at(-1) as string,
        'https://test-connector.quiltt.app'
      )
      expect(delivered).toEqual([
        expect.objectContaining({ source: 'quiltt', type: 'Options', token: 'test-token' }),
      ])
    })

    it('only hands the session to the Connector origin', async () => {
      render(<QuilttConnector {...defaultProps} />)

      await waitForWebView()
      const injectJavaScript = setWebViewRef()

      act(() => {
        capturedWebViewProps.onShouldStartLoadWithRequest({
          url: 'quilttconnector://Load?connectorId=test-connector',
        })
      })

      await waitFor(() => expect(injectJavaScript).toHaveBeenCalled())
      const [script] = optionsScripts(injectJavaScript)

      // The script runs in whichever document is on screen: it posts to the
      // Connector and to nothing else.
      expect(runOptionsScript(script, 'https://attacker.example')).toEqual([])
      expect(runOptionsScript(script, 'https://test-connector.quiltt.app')).toEqual([
        expect.objectContaining({ source: 'quiltt', type: 'Options', token: 'test-token' }),
      ])
    })

    // Mirrors the Connector's token, authenticate and reconnect specs.
    describe('Connector options', () => {
      const CONNECTOR_ORIGIN = 'https://test-connector.quiltt.app'

      afterEach(() => {
        sessionMocks.current = { token: 'test-token' }
      })

      const loadConnector = async (
        props: Record<string, unknown> = {},
        handshake: 'trusted' | 'held' = 'trusted'
      ) => {
        const onLoad = vi.fn()
        const view = render(<QuilttConnector {...defaultProps} {...props} onLoad={onLoad} />)

        await waitForWebView()
        const injectJavaScript = setWebViewRef()

        if (handshake === 'trusted') {
          act(() => {
            capturedWebViewProps.onShouldStartLoadWithRequest(
              iosRequest('quilttconnector://Load?connectorId=test-connector')
            )
          })
        } else {
          // Android names no sender, so a Load during the navigation waits for the commit.
          act(() => {
            capturedWebViewProps.onLoadStart({ nativeEvent: { url: CONNECTOR_DOCUMENT_URL } })
          })
          act(() => {
            capturedWebViewProps.onShouldStartLoadWithRequest({
              url: 'quilttconnector://Load?connectorId=test-connector',
            })
          })
          act(() => {
            capturedWebViewProps.onLoadEnd({
              nativeEvent: {
                url: CONNECTOR_DOCUMENT_URL,
                loading: false,
                title: '',
                canGoBack: false,
                canGoForward: false,
                lockIdentifier: 0,
              },
            })
          })
        }
        await waitFor(() => expect(onLoad).toHaveBeenCalled())

        // One Connector document, shared by every script injected into it.
        const posted: Array<Record<string, unknown>> = []
        const document = vm.createContext({
          window: {
            location: { origin: CONNECTOR_ORIGIN },
            postMessage: (options: Record<string, unknown>) => posted.push(options),
          },
        })
        let delivered = 0
        const deliver = () => {
          for (const script of optionsScripts(injectJavaScript).slice(delivered)) {
            vm.runInContext(script, document)
          }
          delivered = optionsScripts(injectJavaScript).length
          return posted
        }

        const rerender = (next: Record<string, unknown> = props) =>
          view.rerender(<QuilttConnector {...defaultProps} {...next} onLoad={onLoad} />)

        return { deliver, rerender, injectJavaScript }
      }

      it('hands the Connector the session, reconnect ID and institution together', async () => {
        const { deliver } = await loadConnector({
          connectionId: 'connection_reconnect',
          institution: 'institution_test',
        })

        expect(deliver()).toEqual([
          {
            source: 'quiltt',
            type: 'Options',
            token: 'test-token',
            connectorId: 'test-connector',
            connectionId: 'connection_reconnect',
            institution: 'institution_test',
          },
        ])
      })

      it('leaves out a reconnect ID and institution that are not set', async () => {
        const { deliver } = await loadConnector({ connectionId: undefined, institution: undefined })

        expect(deliver()).toEqual([
          { source: 'quiltt', type: 'Options', token: 'test-token', connectorId: 'test-connector' },
        ])
      })

      it('keeps quotes in a value from breaking the script', async () => {
        const institution = `O'Brien "Federal" \\ Bank`
        const { deliver } = await loadConnector({ institution })

        expect(deliver()).toEqual([expect.objectContaining({ institution })])
      })

      it('leaves the Connector to sign the user in when there is no session', async () => {
        sessionMocks.current = null
        const { deliver } = await loadConnector()

        // Absent, not null: null would sign out a session the Connector resumed itself.
        const [options] = deliver()
        expect(options).not.toHaveProperty('token')
      })

      it('hands a document the same options only once', async () => {
        const { deliver, injectJavaScript } = await loadConnector()

        // A repeat Load in the same document would otherwise remount the Connector.
        act(() => {
          capturedWebViewProps.onShouldStartLoadWithRequest(
            iosRequest('quilttconnector://Load?connectorId=test-connector')
          )
        })
        await waitFor(() => expect(optionsScripts(injectJavaScript).length).toBe(2))

        expect(deliver()).toHaveLength(1)
      })

      it('sends a token that arrives after the Connector loads', async () => {
        sessionMocks.current = null
        const { deliver, rerender } = await loadConnector()
        deliver()

        sessionMocks.current = { token: 'late_token' }
        rerender()

        expect(deliver().at(-1)).toEqual(expect.objectContaining({ token: 'late_token' }))
      })

      it('sends a rotated token', async () => {
        const { deliver, rerender } = await loadConnector()
        deliver()

        sessionMocks.current = { token: 'rotated_token' }
        rerender()

        const posted = deliver()
        expect(posted).toHaveLength(2)
        expect(posted.at(-1)).toEqual(expect.objectContaining({ token: 'rotated_token' }))
      })

      it('signs the Connector out when the session ends', async () => {
        const { deliver, rerender } = await loadConnector({ connectionId: 'connection_reconnect' })
        deliver()

        sessionMocks.current = null
        rerender({ connectionId: 'connection_reconnect' })

        expect(deliver().at(-1)).toEqual(
          expect.objectContaining({ token: null, connectionId: 'connection_reconnect' })
        )
      })

      it('sends a new reconnect ID or institution with the current token', async () => {
        const { deliver, rerender } = await loadConnector({
          connectionId: undefined,
          institution: undefined,
        })
        deliver()

        rerender({ connectionId: 'connection_next', institution: undefined })
        expect(deliver().at(-1)).toEqual({
          source: 'quiltt',
          type: 'Options',
          token: 'test-token',
          connectorId: 'test-connector',
          connectionId: 'connection_next',
        })

        rerender({ connectionId: undefined, institution: 'institution_next' })
        expect(deliver().at(-1)).toEqual(
          expect.objectContaining({ token: 'test-token', institution: 'institution_next' })
        )
      })

      it('keeps sending updates after a handshake held for the commit', async () => {
        const { deliver, rerender } = await loadConnector({}, 'held')
        expect(deliver().at(-1)).toEqual(expect.objectContaining({ token: 'test-token' }))

        sessionMocks.current = null
        rerender()

        expect(deliver().at(-1)).toEqual(expect.objectContaining({ token: null }))
      })

      it('keeps sending updates after a held handshake in a later document', async () => {
        const { deliver, rerender } = await loadConnector()
        deliver()

        // A second document whose Load arrives before its navigation settles.
        act(() => {
          capturedWebViewProps.onLoadStart({ nativeEvent: { url: CONNECTOR_DOCUMENT_URL } })
        })
        act(() => {
          capturedWebViewProps.onShouldStartLoadWithRequest({
            url: 'quilttconnector://Load?connectorId=test-connector',
          })
        })
        act(() => {
          capturedWebViewProps.onLoadEnd({
            nativeEvent: {
              url: CONNECTOR_DOCUMENT_URL,
              loading: false,
              title: '',
              canGoBack: false,
              canGoForward: false,
              lockIdentifier: 0,
            },
          })
        })

        sessionMocks.current = null
        rerender()

        expect(deliver().at(-1)).toEqual(expect.objectContaining({ token: null }))
      })

      it('waits for the Load of a document that starts loading', async () => {
        const { deliver, rerender, injectJavaScript } = await loadConnector()
        deliver()
        const sent = optionsScripts(injectJavaScript).length

        // The new document's listener may not be ready, and a message it misses would
        // still be recorded as delivered.
        act(() => {
          capturedWebViewProps.onLoadStart({ nativeEvent: { url: CONNECTOR_DOCUMENT_URL } })
        })
        sessionMocks.current = { token: 'rotated_token' }
        rerender()
        expect(optionsScripts(injectJavaScript)).toHaveLength(sent)

        act(() => {
          capturedWebViewProps.onShouldStartLoadWithRequest(
            iosRequest('quilttconnector://Load?connectorId=test-connector')
          )
        })
        await waitFor(() => expect(optionsScripts(injectJavaScript).length).toBe(sent + 1))
        expect(deliver().at(-1)).toEqual(expect.objectContaining({ token: 'rotated_token' }))
      })

      it('sends a session change that lands before the Load frame runs', async () => {
        const frames: FrameRequestCallback[] = []
        vi.spyOn(global, 'requestAnimationFrame').mockImplementation((callback) => {
          frames.push(callback)
          return frames.length
        })

        const onLoad = vi.fn()
        const view = render(<QuilttConnector {...defaultProps} onLoad={onLoad} />)
        await waitForWebView()
        const injectJavaScript = setWebViewRef()

        act(() => {
          capturedWebViewProps.onShouldStartLoadWithRequest(
            iosRequest('quilttconnector://Load?connectorId=test-connector')
          )
        })

        sessionMocks.current = { token: 'token_before_frame' }
        view.rerender(<QuilttConnector {...defaultProps} onLoad={onLoad} />)

        act(() => {
          for (const frame of frames) frame(0)
        })
        await waitFor(() => expect(onLoad).toHaveBeenCalled())

        expect(
          runOptionsScript(optionsScripts(injectJavaScript).at(-1) as string, CONNECTOR_ORIGIN)
        ).toEqual([expect.objectContaining({ token: 'token_before_frame' })])
      })

      it('keeps sending updates when a trusted Load is followed by its commit', async () => {
        const frames: FrameRequestCallback[] = []
        vi.spyOn(global, 'requestAnimationFrame').mockImplementation((callback) => {
          frames.push(callback)
          return frames.length
        })

        const onLoad = vi.fn()
        const view = render(<QuilttConnector {...defaultProps} onLoad={onLoad} />)
        await waitForWebView()
        const injectJavaScript = setWebViewRef()

        // Trusted on arrival; the next navigation starts before its frame runs.
        act(() => {
          capturedWebViewProps.onShouldStartLoadWithRequest(
            iosRequest('quilttconnector://Load?connectorId=test-connector')
          )
        })
        act(() => {
          capturedWebViewProps.onLoadStart({ nativeEvent: { url: CONNECTOR_DOCUMENT_URL } })
        })
        act(() => {
          for (const frame of frames) frame(0)
        })
        await waitFor(() => expect(onLoad).toHaveBeenCalled())

        act(() => {
          capturedWebViewProps.onLoadEnd({
            nativeEvent: {
              url: CONNECTOR_DOCUMENT_URL,
              loading: false,
              title: '',
              canGoBack: false,
              canGoForward: false,
              lockIdentifier: 0,
            },
          })
        })

        sessionMocks.current = null
        view.rerender(<QuilttConnector {...defaultProps} onLoad={onLoad} />)

        expect(
          runOptionsScript(optionsScripts(injectJavaScript).at(-1) as string, CONNECTOR_ORIGIN)
        ).toEqual([expect.objectContaining({ token: null })])
      })

      it('keeps sending updates after a failed navigation', async () => {
        const { deliver, rerender } = await loadConnector()
        deliver()

        act(() => {
          capturedWebViewProps.onLoadStart({ nativeEvent: { url: 'https://plaid.example/oauth' } })
        })
        act(() => {
          capturedWebViewProps.onError({
            nativeEvent: {
              code: -1,
              description: 'The WebView failed to load.',
              url: 'https://plaid.example/oauth',
            },
          })
        })

        sessionMocks.current = null
        rerender()

        expect(deliver().at(-1)).toEqual(expect.objectContaining({ token: null }))
      })

      it('keeps sending updates after a failed load ends', async () => {
        const { deliver, rerender } = await loadConnector()
        deliver()

        act(() => {
          capturedWebViewProps.onLoadStart({ nativeEvent: { url: 'https://plaid.example/oauth' } })
        })
        act(() => {
          capturedWebViewProps.onLoadEnd({
            nativeEvent: {
              description: 'net::ERR_FAILED',
              url: 'https://plaid.example/oauth',
            },
          })
        })

        sessionMocks.current = null
        rerender()

        expect(deliver().at(-1)).toEqual(expect.objectContaining({ token: null }))
      })

      it('sends nothing before the Connector loads', async () => {
        const { rerender } = render(<QuilttConnector {...defaultProps} />)
        await waitForWebView()
        const injectJavaScript = setWebViewRef()

        sessionMocks.current = { token: 'rotated_token' }
        rerender(<QuilttConnector {...defaultProps} />)

        expect(optionsScripts(injectJavaScript)).toEqual([])
      })
    })

    it('drops an untrusted URL reported by a native WebView error', async () => {
      const onExitError = vi.fn()
      const { getByText } = render(<QuilttConnector {...defaultProps} onExitError={onExitError} />)

      await waitForWebView()

      act(() => {
        capturedWebViewProps.onHttpError({
          nativeEvent: {
            statusCode: 503,
            description: 'Service Unavailable',
            url: 'https://attacker.example/pixel?user=1',
          },
        })
      })

      await waitFor(() => expect(getByText('Exit')).toBeTruthy())
      fireEvent.press(getByText('Exit'))

      const [metadata] = onExitError.mock.calls[0]
      expect(metadata.error.code).toBe('webview_failed')
      expect(metadata.error.url).toBeUndefined()
    })

    it('does not fire terminal callbacks twice when the page also signals the failure', async () => {
      const onExitError = vi.fn()
      const onExit = vi.fn()
      const { getByText } = render(
        <QuilttConnector {...defaultProps} onExit={onExit} onExitError={onExitError} />
      )

      await waitForWebView()
      const assetUrl = 'https://cdn.quiltt.io/vite/assets/chunk-missing.js'

      act(() => {
        capturedWebViewProps.onMessage({
          nativeEvent: {
            url: CONNECTOR_DOCUMENT_URL,
            data: JSON.stringify({
              source: 'quiltt',
              type: 'startup_error',
              code: 'asset_load_failed',
              url: assetUrl,
              message: 'A required Connector asset could not be loaded.',
            }),
          },
        })
      })

      await waitFor(() => expect(getByText('Try again')).toBeTruthy())

      act(() => {
        capturedWebViewProps.onShouldStartLoadWithRequest({
          url: `quilttconnector://ExitError?reason=asset_load_failed&url=${encodeURIComponent(assetUrl)}`,
        })
      })
      await new Promise((resolve) => setTimeout(resolve, 50))

      expect(onExitError).toHaveBeenCalledTimes(1)
      expect(onExit).toHaveBeenCalledTimes(1)
    })

    it('ignores an asset error reported after the Load handshake', async () => {
      const onExitError = vi.fn()
      const onLoad = vi.fn()
      render(<QuilttConnector {...defaultProps} onExitError={onExitError} onLoad={onLoad} />)

      await waitForWebView()
      setWebViewRef()

      act(() => {
        capturedWebViewProps.onShouldStartLoadWithRequest({
          url: 'quilttconnector://Load?connectorId=test-connector',
        })
      })
      await waitFor(() => expect(onLoad).toHaveBeenCalled())

      act(() => {
        capturedWebViewProps.onMessage({
          nativeEvent: {
            url: CONNECTOR_DOCUMENT_URL,
            data: JSON.stringify({
              source: 'quiltt',
              type: 'startup_error',
              code: 'asset_load_failed',
              url: 'https://cdn.quiltt.io/vite/assets/chunk-late.js',
              message: 'Late failure',
            }),
          },
        })
      })
      await new Promise((resolve) => setTimeout(resolve, 20))

      expect(onExitError).not.toHaveBeenCalled()
    })

    it('ignores startup messages posted by a page that is not the Connector document', async () => {
      const onEvent = vi.fn()
      const onExit = vi.fn()
      const onExitError = vi.fn()
      render(
        <QuilttConnector
          {...defaultProps}
          onEvent={onEvent}
          onExit={onExit}
          onExitError={onExitError}
          startupTimeoutMs={500}
        />
      )

      await waitForWebView()

      // The WebView also hosts third-party pages during OAuth, and any of them
      // can reach the message bridge, so a trusted URL inside the payload is
      // not proof that the Connector sent it.
      act(() => {
        capturedWebViewProps.onMessage({
          nativeEvent: {
            url: 'https://evil.example.com/oauth-callback',
            data: JSON.stringify({
              source: 'quiltt',
              type: 'startup_error',
              code: 'asset_load_failed',
              url: 'https://cdn.quiltt.io/vite/assets/chunk-missing.js',
              message: 'A required Connector asset could not be loaded.',
            }),
          },
        })
      })
      await new Promise((resolve) => setTimeout(resolve, 20))

      expect(onEvent).not.toHaveBeenCalled()
      expect(onExit).not.toHaveBeenCalled()
      expect(onExitError).not.toHaveBeenCalled()
    })

    it('keeps the startup deadline running when a non-terminal event arrives first', async () => {
      const onEvent = vi.fn()
      const onLoad = vi.fn()
      const { getByTestId, getByText } = render(
        <QuilttConnector
          {...defaultProps}
          onEvent={onEvent}
          onLoad={onLoad}
          startupTimeoutMs={300}
        />
      )

      await waitForWebView()

      act(() => {
        capturedWebViewProps.onShouldStartLoadWithRequest({
          url: 'quilttconnector://Authenticate?connectorId=test-connector',
        })
      })

      // Only Load or a terminal exit ends the startup window, so the loading
      // overlay stays until one of them arrives.
      expect(getByTestId('loading-overlay')).toBeTruthy()

      await waitFor(() => expect(getByText('Exit')).toBeTruthy(), { timeout: 2000 })
      expect(onEvent).toHaveBeenCalledWith(
        ConnectorSDKEventType.ExitError,
        expect.objectContaining({
          error: expect.objectContaining({ code: 'startup_timeout' }),
        })
      )
      expect(onLoad).not.toHaveBeenCalled()
    })

    it('shows a timeout without closing the Connector, then notifies on Exit', async () => {
      const onEvent = vi.fn()
      const onExit = vi.fn()
      const onExitError = vi.fn()
      const { getByText } = render(
        <QuilttConnector
          {...defaultProps}
          onEvent={onEvent}
          onExit={onExit}
          onExitError={onExitError}
          startupTimeoutMs={50}
        />
      )

      await waitForWebView()
      await waitFor(() => expect(getByText('Exit')).toBeTruthy(), { timeout: 2000 })

      expect(onEvent).toHaveBeenCalledWith(
        ConnectorSDKEventType.ExitError,
        expect.objectContaining({
          error: expect.objectContaining({ code: 'startup_timeout' }),
        })
      )
      expect(onExit).not.toHaveBeenCalled()
      expect(onExitError).not.toHaveBeenCalled()

      fireEvent.press(getByText('Exit'))

      expect(onExit).toHaveBeenCalledWith(
        ConnectorSDKEventType.ExitError,
        expect.objectContaining({
          error: expect.objectContaining({ code: 'startup_timeout' }),
        })
      )
      expect(onExitError).toHaveBeenCalled()
    })

    it('reports a booted page whose Load handshake was lost', async () => {
      render(<QuilttConnector {...defaultProps} startupTimeoutMs={50} />)

      await waitForWebView()
      await waitFor(() => expect(notifyMock).toHaveBeenCalled(), { timeout: 2000 })
      setWebViewRef()

      act(() => {
        capturedWebViewProps.onMessage({
          nativeEvent: {
            url: CONNECTOR_DOCUMENT_URL,
            data: JSON.stringify({ source: 'quiltt', type: 'startup_state', booted: true }),
          },
        })
      })

      await waitFor(() =>
        expect(
          notifyMock.mock.calls.some(
            ([error]) =>
              error instanceof Error &&
              error.message === 'Connector booted but the Load handshake was not received'
          )
        ).toBe(true)
      )
    })

    it('does not report a lost handshake after a late Load recovers', async () => {
      const onLoad = vi.fn()
      render(<QuilttConnector {...defaultProps} onLoad={onLoad} startupTimeoutMs={50} />)

      await waitForWebView()
      await waitFor(() => expect(notifyMock).toHaveBeenCalled(), { timeout: 2000 })
      setWebViewRef()

      act(() => {
        capturedWebViewProps.onShouldStartLoadWithRequest({
          url: 'quilttconnector://Load?connectorId=test-connector',
        })
      })
      await waitFor(() => expect(onLoad).toHaveBeenCalled())

      // The boot-marker reply races the recovery it exists to explain.
      act(() => {
        capturedWebViewProps.onMessage({
          nativeEvent: {
            url: CONNECTOR_DOCUMENT_URL,
            data: JSON.stringify({ source: 'quiltt', type: 'startup_state', booted: true }),
          },
        })
      })
      await new Promise((resolve) => setTimeout(resolve, 50))

      expect(
        notifyMock.mock.calls.some(
          ([error]) =>
            error instanceof Error &&
            error.message === 'Connector booted but the Load handshake was not received'
        )
      ).toBe(false)
    })

    it('recovers when Load arrives after the timeout screen is showing', async () => {
      const onLoad = vi.fn()
      const onExitError = vi.fn()
      const { getByText, queryByTestId } = render(
        <QuilttConnector
          {...defaultProps}
          onLoad={onLoad}
          onExitError={onExitError}
          startupTimeoutMs={50}
        />
      )

      await waitForWebView()
      await waitFor(() => expect(getByText('Exit')).toBeTruthy(), { timeout: 2000 })
      setWebViewRef()

      act(() => {
        capturedWebViewProps.onShouldStartLoadWithRequest({
          url: 'quilttconnector://Load?connectorId=test-connector',
        })
      })

      await waitFor(() => expect(onLoad).toHaveBeenCalled())
      expect(queryByTestId('error-screen')).toBeNull()
      expect(onExitError).not.toHaveBeenCalled()
    })

    it('does not time out once Load has arrived', async () => {
      const onEvent = vi.fn()
      const onLoad = vi.fn()
      render(
        <QuilttConnector
          {...defaultProps}
          onEvent={onEvent}
          onLoad={onLoad}
          startupTimeoutMs={500}
        />
      )

      await waitForWebView()
      setWebViewRef()

      act(() => {
        capturedWebViewProps.onShouldStartLoadWithRequest({
          url: 'quilttconnector://Load?connectorId=test-connector',
        })
      })
      await waitFor(() => expect(onLoad).toHaveBeenCalled())
      await new Promise((resolve) => setTimeout(resolve, 600))

      expect(onEvent).not.toHaveBeenCalledWith(ConnectorSDKEventType.ExitError, expect.anything())
    })

    it('does not synthesize an error for an ordinary early dismissal', async () => {
      const onEvent = vi.fn()
      const onExitAbort = vi.fn()
      render(
        <QuilttConnector
          {...defaultProps}
          onEvent={onEvent}
          onExitAbort={onExitAbort}
          startupTimeoutMs={500}
        />
      )

      await waitForWebView()
      act(() => {
        capturedWebViewProps.onShouldStartLoadWithRequest({
          url: 'quilttconnector://ExitAbort?connectorId=test-connector',
        })
      })
      await waitFor(() => expect(onExitAbort).toHaveBeenCalled())
      await new Promise((resolve) => setTimeout(resolve, 600))

      expect(onEvent).not.toHaveBeenCalledWith(ConnectorSDKEventType.ExitError, expect.anything())
    })

    it('clears the watchdog on unmount', async () => {
      const onEvent = vi.fn()
      const { unmount } = render(
        <QuilttConnector {...defaultProps} onEvent={onEvent} startupTimeoutMs={500} />
      )

      await waitForWebView()
      unmount()
      await new Promise((resolve) => setTimeout(resolve, 600))

      expect(onEvent).not.toHaveBeenCalled()
    })

    it('covers the WebView with a loading overlay until Load arrives', async () => {
      const onLoad = vi.fn()
      const { getByTestId, queryByTestId } = render(
        <QuilttConnector {...defaultProps} onLoad={onLoad} />
      )

      await waitForWebView()
      expect(getByTestId('loading-overlay')).toBeTruthy()
      setWebViewRef()

      act(() => {
        capturedWebViewProps.onShouldStartLoadWithRequest({
          url: 'quilttconnector://Load?connectorId=test-connector',
        })
      })

      await waitFor(() => expect(onLoad).toHaveBeenCalled())
      expect(queryByTestId('loading-overlay')).toBeNull()
    })

    it('reports a trusted asset error from the injected monitor after the grace period', async () => {
      render(<QuilttConnector {...defaultProps} />)
      await waitForWebView()

      const monitor = runStartupMonitor()
      const assetUrl = 'https://cdn.quiltt.io/vite/assets/chunk-missing.js'

      monitor.dispatchResourceError({ tagName: 'SCRIPT', src: assetUrl })

      // The Connector's own recovery gets the first chance at the failure.
      expect(monitor.timerDelays).toEqual([2000])
      expect(monitor.posted).toEqual([])

      monitor.runTimers()

      expect(monitor.posted).toEqual([
        {
          source: 'quiltt',
          type: 'startup_error',
          code: 'asset_load_failed',
          kind: 'resource',
          url: assetUrl,
          message: 'A required Connector asset could not be loaded.',
        },
      ])
    })

    it('ignores untrusted and non-asset errors in the injected monitor', async () => {
      render(<QuilttConnector {...defaultProps} />)
      await waitForWebView()

      const monitor = runStartupMonitor()

      monitor.dispatchResourceError({
        tagName: 'SCRIPT',
        src: 'https://evil.example.com/vite/assets/chunk.js',
      })
      monitor.dispatchResourceError({
        tagName: 'SCRIPT',
        src: 'http://cdn.quiltt.io/vite/assets/chunk.js',
      })
      monitor.dispatchResourceError({
        tagName: 'LINK',
        rel: 'stylesheet',
        href: 'https://cdn.quiltt.io/vite/assets/index.css',
      })
      monitor.dispatchResourceError({
        tagName: 'IMG',
        src: 'https://cdn.quiltt.io/vite/assets/chunk.js',
      })
      monitor.dispatchResourceError({})
      monitor.runTimers()

      expect(monitor.posted).toEqual([])

      // An ignored event must not consume the single report slot.
      monitor.dispatchResourceError({
        tagName: 'LINK',
        rel: 'modulepreload',
        href: 'https://cdn.quiltt.io/vite/assets/entry.js',
      })
      monitor.runTimers()

      expect(monitor.posted.map((message) => message.url)).toEqual([
        'https://cdn.quiltt.io/vite/assets/entry.js',
      ])
    })

    it('reports only the first trusted asset error from the injected monitor', async () => {
      render(<QuilttConnector {...defaultProps} />)
      await waitForWebView()

      const monitor = runStartupMonitor()
      const preloadUrl = 'https://cdn.quiltt.io/vite/assets/entry.js'

      monitor.dispatchPreloadError({ url: preloadUrl })
      monitor.dispatchResourceError({
        tagName: 'SCRIPT',
        src: 'https://cdn.quiltt.io/vite/assets/chunk-later.js',
      })
      monitor.runTimers()

      expect(monitor.posted).toHaveLength(1)
      expect(monitor.posted[0]).toMatchObject({ kind: 'preload', url: preloadUrl })
    })

    it('shows the error screen for a failure reported by the injected monitor', async () => {
      const onExitError = vi.fn()
      const { getByText } = render(<QuilttConnector {...defaultProps} onExitError={onExitError} />)
      await waitForWebView()

      const monitor = runStartupMonitor()
      const assetUrl = 'https://cdn.quiltt.io/vite/assets/chunk-missing.js'

      monitor.dispatchResourceError({ tagName: 'SCRIPT', src: assetUrl })
      monitor.runTimers()

      act(() => {
        capturedWebViewProps.onMessage({
          nativeEvent: {
            url: CONNECTOR_DOCUMENT_URL,
            data: JSON.stringify(monitor.posted[0]),
          },
        })
      })

      await waitFor(() => expect(getByText('Try again')).toBeTruthy())
      expect(onExitError).toHaveBeenCalledWith(
        expect.objectContaining({
          error: expect.objectContaining({ code: 'asset_load_failed', url: assetUrl }),
        })
      )
    })

    it('keeps one startup deadline across parent rerenders', async () => {
      const props = { ...defaultProps, startupTimeoutMs: 300 }
      const { getByText, rerender } = render(
        <QuilttConnector {...props} onEvent={() => {}} onExitError={() => {}} />
      )

      await waitForWebView()

      // New inline handlers on every render must not extend the deadline.
      for (let index = 0; index < 8; index++) {
        rerender(<QuilttConnector {...props} onEvent={() => {}} onExitError={() => {}} />)
        await new Promise((resolve) => setTimeout(resolve, 100))
      }

      expect(getByText('Exit')).toBeTruthy()
    })

    it('surfaces a failure from a new document after an earlier one loaded', async () => {
      const onLoad = vi.fn()
      const onExitError = vi.fn()
      const { getByText, rerender } = render(
        <QuilttConnector {...defaultProps} onLoad={onLoad} onExitError={onExitError} />
      )

      await waitForWebView()
      act(() => {
        capturedWebViewProps.onShouldStartLoadWithRequest({
          url: 'quilttconnector://Load?connectorId=test-connector',
        })
      })
      await waitFor(() => expect(onLoad).toHaveBeenCalled())

      // A theme change reloads the WebView with a new `source`.
      rerender(<QuilttConnector {...defaultProps} themeMode="light" onExitError={onExitError} />)
      await waitFor(() => expect(capturedWebViewProps.source.uri).toContain('theme_mode=light'))

      act(() => {
        capturedWebViewProps.onError({
          nativeEvent: {
            code: -1,
            description: 'The second document failed to load.',
            url: 'https://test-connector.quiltt.app/',
          },
        })
      })

      await waitFor(() => expect(getByText('Exit')).toBeTruthy())
      fireEvent.press(getByText('Exit'))
      expect(onExitError).toHaveBeenCalledWith(
        expect.objectContaining({
          error: expect.objectContaining({ code: 'webview_failed' }),
        })
      )
    })

    it('clears a failed preflight when the connector changes', async () => {
      fetchSpy.mockImplementation((input: any) =>
        Promise.resolve(
          new Response('', { status: String(input).includes('broken-connector') ? 404 : 200 })
        )
      )

      const { queryByTestId, rerender } = render(
        <QuilttConnector {...defaultProps} connectorId="broken-connector" />
      )

      await waitFor(() => expect(queryByTestId('error-screen')).toBeTruthy())

      rerender(<QuilttConnector {...defaultProps} connectorId="fixed-connector" />)

      await waitFor(() => expect(queryByTestId('loading-screen')).toBeNull())
      expect(queryByTestId('error-screen')).toBeNull()
      expect(capturedWebViewProps.source.uri).toContain('https://fixed-connector.quiltt.app')
    })

    it('keeps the invalid-connector error when a mounted connector switches to an invalid id', async () => {
      const onEvent = vi.fn()
      const onExitError = vi.fn()
      const { getByText, rerender } = render(
        <QuilttConnector {...defaultProps} onEvent={onEvent} onExitError={onExitError} />
      )

      await waitForWebView()

      // A `/` in the ID would retarget the WebView host, so it is refused.
      rerender(
        <QuilttConnector
          {...defaultProps}
          connectorId="test-connector/evil.example.com"
          onEvent={onEvent}
          onExitError={onExitError}
        />
      )

      await waitFor(() => expect(getByText('Exit')).toBeTruthy())
      expect(getByText('Invalid connector ID. Unable to load the Quiltt Connector.')).toBeTruthy()
      expect(onEvent).toHaveBeenCalledWith(
        ConnectorSDKEventType.ExitError,
        expect.objectContaining({
          error: expect.objectContaining({
            message: 'Invalid connector ID. Unable to load the Quiltt Connector.',
          }),
        })
      )

      fireEvent.press(getByText('Exit'))
      expect(onExitError).toHaveBeenCalledWith(
        expect.objectContaining({
          error: expect.objectContaining({
            message: 'Invalid connector ID. Unable to load the Quiltt Connector.',
          }),
        })
      )
    })
  })

  describe('Provider session validation', () => {
    beforeEach(() => {
      Platform.OS = 'ios'
      mockConnectorDocument()
    })

    const waitForWebView = () =>
      waitFor(() => {
        expect(capturedWebViewProps).toBeTruthy()
      })

    const setWebViewRef = () => {
      const injectJavaScript = vi.fn()
      if (capturedWebViewRef && typeof capturedWebViewRef === 'object') {
        ;(capturedWebViewRef as any).current = { injectJavaScript }
      }
      return injectJavaScript
    }

    const CONNECTOR_ORIGIN = 'https://test-connector.quiltt.app'

    const optionsScripts = (injectJavaScript: ReturnType<typeof vi.fn>) =>
      injectJavaScript.mock.calls
        .map(([script]) => script as string)
        .filter((script) => script.includes('"type":"Options"'))

    const runOptionsScript = (script: string) => {
      const posted: Array<Record<string, unknown>> = []
      const context = vm.createContext({
        window: {
          location: { origin: CONNECTOR_ORIGIN },
          postMessage: (options: Record<string, unknown>) => posted.push(options),
        },
      })
      vm.runInContext(script, context)
      return posted
    }

    const sendTrustedLoad = () => {
      act(() => {
        capturedWebViewProps.onShouldStartLoadWithRequest(
          iosRequest('quilttconnector://Load?connectorId=test-connector')
        )
      })
    }

    it('holds the WebView while a provider token validates instead of using a stale session', async () => {
      sessionMocks.current = { token: 'stale-token' }
      authStateMocks.current = { token: 'provider-token', status: 'pending' }

      const view = render(<QuilttConnector {...defaultProps} />)

      await waitFor(() => expect(fetchSpy).toHaveBeenCalled())
      expect(capturedWebViewProps).toBeNull()

      sessionMocks.current = { token: 'provider-token' }
      authStateMocks.current = { token: 'provider-token', status: 'validated' }
      view.rerender(<QuilttConnector {...defaultProps} />)

      await waitForWebView()
      const injectJavaScript = setWebViewRef()
      sendTrustedLoad()

      await waitFor(() => expect(optionsScripts(injectJavaScript)).toHaveLength(1))
      expect(runOptionsScript(optionsScripts(injectJavaScript)[0])).toEqual([
        expect.objectContaining({ source: 'quiltt', type: 'Options', token: 'provider-token' }),
      ])
    })

    it('hands over a session the app set after the provider token validated', async () => {
      sessionMocks.current = { token: 'replacement-token' }
      authStateMocks.current = {
        token: 'provider-token',
        status: 'validated',
        sessionReplaced: true,
      }

      render(<QuilttConnector {...defaultProps} />)

      await waitForWebView()
      const injectJavaScript = setWebViewRef()
      sendTrustedLoad()

      await waitFor(() => expect(optionsScripts(injectJavaScript)).toHaveLength(1))
      expect(runOptionsScript(optionsScripts(injectJavaScript)[0])).toEqual([
        expect.objectContaining({ source: 'quiltt', type: 'Options', token: 'replacement-token' }),
      ])
    })

    it('hands over a session that replaced the provider token while it was being checked', async () => {
      sessionMocks.current = { token: 'replacement-token' }
      authStateMocks.current = { token: 'provider-token', status: 'skipped' }

      render(<QuilttConnector {...defaultProps} />)

      await waitForWebView()
      const injectJavaScript = setWebViewRef()
      sendTrustedLoad()

      await waitFor(() => expect(optionsScripts(injectJavaScript)).toHaveLength(1))
      expect(runOptionsScript(optionsScripts(injectJavaScript)[0])).toEqual([
        expect.objectContaining({ source: 'quiltt', type: 'Options', token: 'replacement-token' }),
      ])
    })

    it('waits for validation even when the stored session already matches the provider token', async () => {
      sessionMocks.current = { token: 'provider-token' }
      authStateMocks.current = { token: 'provider-token', status: 'pending' }

      const view = render(<QuilttConnector {...defaultProps} />)
      await waitFor(() => expect(fetchSpy).toHaveBeenCalled())
      expect(capturedWebViewProps).toBeNull()

      authStateMocks.current = { token: 'provider-token', status: 'validated' }
      view.rerender(<QuilttConnector {...defaultProps} />)
      await waitForWebView()
    })

    it('waits for storage before mounting when no provider token is set', async () => {
      sessionMocks.current = null
      sessionMocks.restored = false
      authStateMocks.current = { status: 'none' }

      const view = render(<QuilttConnector {...defaultProps} />)
      await waitFor(() => expect(fetchSpy).toHaveBeenCalled())
      expect(capturedWebViewProps).toBeNull()

      sessionMocks.restored = true
      view.rerender(<QuilttConnector {...defaultProps} />)
      await waitForWebView()
    })

    it('reports a rejected provider token as session_unavailable, exiting when Exit is pressed', async () => {
      sessionMocks.current = { token: 'stale-token' }
      authStateMocks.current = { token: 'provider-token', status: 'rejected' }
      const onEvent = vi.fn()
      const onExit = vi.fn()
      const onExitError = vi.fn()

      const { getByText } = render(
        <QuilttConnector
          {...defaultProps}
          onEvent={onEvent}
          onExit={onExit}
          onExitError={onExitError}
        />
      )

      const expectedError = expect.objectContaining({
        connectorId: 'test-connector',
        error: expect.objectContaining({ code: 'session_unavailable' }),
      })
      await waitFor(() =>
        expect(onEvent).toHaveBeenCalledWith(ConnectorSDKEventType.ExitError, expectedError)
      )
      expect(onExit).not.toHaveBeenCalled()
      expect(onExitError).not.toHaveBeenCalled()
      expect(capturedWebViewProps).toBeNull()

      fireEvent.press(getByText('Exit'))

      expect(onExit).toHaveBeenCalledWith(ConnectorSDKEventType.ExitError, expectedError)
      expect(onExitError).toHaveBeenCalledWith(expectedError)
    })

    it('reports session_unavailable when validation fails transiently', async () => {
      sessionMocks.current = null
      authStateMocks.current = { token: 'provider-token', status: 'failed' }
      const onEvent = vi.fn()
      const onExitError = vi.fn()

      const { getByText } = render(
        <QuilttConnector {...defaultProps} onEvent={onEvent} onExitError={onExitError} />
      )

      await waitFor(() => expect(onEvent).toHaveBeenCalled())
      fireEvent.press(getByText('Exit'))

      expect(onExitError).toHaveBeenCalledWith(
        expect.objectContaining({
          error: expect.objectContaining({ code: 'session_unavailable' }),
        })
      )
      expect(capturedWebViewProps).toBeNull()
    })

    it('notifies the host once when a rejected token and a preflight failure share a startup', async () => {
      mockConnectorDocument(FAILING_ASSET_URL)
      sessionMocks.current = null
      authStateMocks.current = { token: 'provider-token', status: 'pending' }
      const onEvent = vi.fn()
      const onExit = vi.fn()
      const onExitError = vi.fn()

      const view = render(
        <QuilttConnector
          {...defaultProps}
          onEvent={onEvent}
          onExit={onExit}
          onExitError={onExitError}
        />
      )

      await waitFor(() => expect(onExitError).toHaveBeenCalledTimes(1))

      authStateMocks.current = { token: 'provider-token', status: 'rejected' }
      view.rerender(
        <QuilttConnector
          {...defaultProps}
          onEvent={onEvent}
          onExit={onExit}
          onExitError={onExitError}
        />
      )

      await waitFor(() => expect(view.getByText('Unable to verify your session.')).toBeTruthy())
      expect(onEvent).toHaveBeenCalledTimes(1)
      expect(onExit).toHaveBeenCalledTimes(1)
      expect(onExitError).toHaveBeenCalledTimes(1)
    })

    it('notifies the host once when a preflight failure follows a rejected token', async () => {
      mockConnectorDocument(FAILING_ASSET_URL)
      sessionMocks.current = null
      authStateMocks.current = { token: 'provider-token', status: 'rejected' }
      const onEvent = vi.fn()
      const onExit = vi.fn()
      const onExitError = vi.fn()

      const { getByText } = render(
        <QuilttConnector
          {...defaultProps}
          onEvent={onEvent}
          onExit={onExit}
          onExitError={onExitError}
        />
      )

      await waitFor(() => expect(onEvent).toHaveBeenCalledTimes(1))

      // Preflight still runs while the token is rejected; its asset failure must not
      // notify the same startup a second time.
      await waitFor(() =>
        expect(fetchSpy).toHaveBeenCalledWith(
          FAILING_ASSET_URL,
          expect.objectContaining({ method: 'HEAD' })
        )
      )
      await new Promise((resolve) => setTimeout(resolve, 50))

      expect(getByText('Unable to verify your session.')).toBeTruthy()
      expect(onEvent).toHaveBeenCalledTimes(1)
      expect(onExit).not.toHaveBeenCalled()
      expect(onExitError).not.toHaveBeenCalled()

      fireEvent.press(getByText('Exit'))

      expect(onExit).toHaveBeenCalledTimes(1)
      expect(onExitError).toHaveBeenCalledTimes(1)
    })

    it('notifies the host once however often Exit is pressed on the session failure screen', async () => {
      sessionMocks.current = null
      authStateMocks.current = { token: 'provider-token', status: 'rejected' }
      const onEvent = vi.fn()
      const onExit = vi.fn()
      const onExitError = vi.fn()
      const { getByText } = render(
        <QuilttConnector
          {...defaultProps}
          onEvent={onEvent}
          onExit={onExit}
          onExitError={onExitError}
        />
      )

      await waitFor(() => expect(onEvent).toHaveBeenCalledTimes(1))
      fireEvent.press(getByText('Exit'))
      fireEvent.press(getByText('Exit'))

      expect(onExit).toHaveBeenCalledTimes(1)
      expect(onExitError).toHaveBeenCalledTimes(1)
    })

    it('recovers and mounts once the provider token validates', async () => {
      sessionMocks.current = null
      authStateMocks.current = { token: 'token-a', status: 'rejected' }
      const { rerender } = render(<QuilttConnector {...defaultProps} />)

      await waitFor(() => expect(capturedWebViewProps).toBeNull())

      authStateMocks.current = { token: 'token-b', status: 'pending' }
      rerender(<QuilttConnector {...defaultProps} />)
      expect(capturedWebViewProps).toBeNull()

      sessionMocks.current = { token: 'token-b' }
      authStateMocks.current = { token: 'token-b', status: 'validated' }
      rerender(<QuilttConnector {...defaultProps} />)
      await waitForWebView()
    })

    it('signs a loaded Connector out while a new provider token validates', async () => {
      sessionMocks.current = { token: 'token-a' }
      authStateMocks.current = { token: 'token-a', status: 'validated' }

      const view = render(<QuilttConnector {...defaultProps} />)
      await waitForWebView()
      const injectJavaScript = setWebViewRef()
      sendTrustedLoad()
      await waitFor(() => expect(optionsScripts(injectJavaScript)).toHaveLength(1))

      const posted: Array<Record<string, unknown>> = []
      const document = vm.createContext({
        window: {
          location: { origin: CONNECTOR_ORIGIN },
          postMessage: (options: Record<string, unknown>) => posted.push(options),
        },
      })
      const deliver = () => {
        for (const script of optionsScripts(injectJavaScript)) vm.runInContext(script, document)
        return posted
      }
      expect(deliver()).toEqual([expect.objectContaining({ type: 'Options', token: 'token-a' })])

      sessionMocks.current = { token: 'token-a' }
      authStateMocks.current = { token: 'token-b', status: 'pending' }
      view.rerender(<QuilttConnector {...defaultProps} />)

      expect(deliver().at(-1)).toEqual(expect.objectContaining({ token: null }))

      sessionMocks.current = { token: 'token-b' }
      authStateMocks.current = { token: 'token-b', status: 'validated' }
      view.rerender(<QuilttConnector {...defaultProps} />)

      await waitFor(() =>
        expect(runOptionsScript(optionsScripts(injectJavaScript).at(-1) as string)).toEqual([
          expect.objectContaining({ token: 'token-b' }),
        ])
      )
    })

    it('signs out a Connector that signed in on its own while a new provider token validates', async () => {
      sessionMocks.current = null
      authStateMocks.current = { status: 'none' }

      const view = render(<QuilttConnector {...defaultProps} />)
      await waitForWebView()
      const injectJavaScript = setWebViewRef()
      sendTrustedLoad()
      await waitFor(() => expect(optionsScripts(injectJavaScript)).toHaveLength(1))

      const posted: Array<Record<string, unknown>> = []
      const document = vm.createContext({
        window: {
          location: { origin: CONNECTOR_ORIGIN },
          postMessage: (options: Record<string, unknown>) => posted.push(options),
        },
      })
      const deliver = () => {
        for (const script of optionsScripts(injectJavaScript)) vm.runInContext(script, document)
        return posted
      }
      expect(deliver()[0]).not.toHaveProperty('token')

      authStateMocks.current = { token: 'token-b', status: 'pending' }
      view.rerender(<QuilttConnector {...defaultProps} />)

      expect(deliver().at(-1)).toEqual(expect.objectContaining({ token: null }))

      sessionMocks.current = { token: 'token-b' }
      authStateMocks.current = { token: 'token-b', status: 'validated' }
      view.rerender(<QuilttConnector {...defaultProps} />)

      await waitFor(() =>
        expect(runOptionsScript(optionsScripts(injectJavaScript).at(-1) as string)).toEqual([
          expect.objectContaining({ token: 'token-b' }),
        ])
      )
    })
  })
  describe('Navigate and app launcher URL encoding', () => {
    const openNavigate = async (encodedTarget: string) => {
      render(<QuilttConnector {...defaultProps} />)

      await waitFor(() => {
        expect(capturedWebViewProps).toBeTruthy()
      })

      // The Connector appends `source` and `channelId` after `url`.
      const result = capturedWebViewProps.onShouldStartLoadWithRequest({
        url: `quilttconnector://Navigate?url=${encodedTarget}&source=quiltt&channelId=channel_test`,
      })

      expect(result).toBe(false)
    }

    const wrappers: Record<string, (target: string) => string> = {
      'encoded once': (target) => encodeURIComponent(target),
      'encoded by the MX handler and the Connector': (target) =>
        connectorSmartEncode(encodeURIComponent(target)),
      'encoded three times': (target) => encodeTimes(target, 3),
    }

    const navigateCases = Object.entries(wrappers).flatMap(([wrapper, wrap]) =>
      Object.entries(COMPLETE_URLS).map(
        ([shape, target]) => [wrapper, shape, target, wrap(target)] as const
      )
    )

    it.each(navigateCases)(
      'opens a Navigate target %s with %s unchanged',
      async (_wrapper, _shape, target, encodedTarget) => {
        await openNavigate(encodedTarget)

        await waitFor(() => {
          expect(Linking.openURL).toHaveBeenCalledWith(target)
        })
        expect(Linking.openURL).toHaveBeenCalledTimes(1)
      }
    )

    it('keeps the nested redirect parameters of a once-encoded target inside redirect_uri', async () => {
      await openNavigate(
        encodeURIComponent(COMPLETE_URLS['a nested redirect_uri with its own query'])
      )

      await waitFor(() => {
        expect(Linking.openURL).toHaveBeenCalled()
      })

      const opened = new URL(vi.mocked(Linking.openURL).mock.calls[0][0])
      expect(opened.searchParams.has('step')).toBe(false)
      expect(opened.searchParams.has('member')).toBe(false)
      expect(opened.searchParams.get('redirect_uri')).toBe(
        'https://aggregator.example.com/oauth/callback?step=consent&member=MBR-1'
      )
      expect(opened.searchParams.get('scope')).toBe('accounts transactions')
      expect(opened.searchParams.get('state')).toBe('a+b==')
    })

    const launcherCases = [0, 1, 2].flatMap((layers) =>
      Object.entries(COMPLETE_URLS).map(
        ([shape, launcher]) => [layers, shape, launcher, encodeTimes(launcher, layers)] as const
      )
    )

    it.each(launcherCases)(
      'passes an app launcher URL encoded %i time(s) with %s to the Connector unchanged',
      async (_layers, _shape, launcher, appLauncherUrl) => {
        render(<QuilttConnector {...defaultProps} appLauncherUrl={appLauncherUrl} />)

        await waitFor(() => {
          expect(capturedWebViewProps).toBeTruthy()
        })

        const url = new URL(capturedWebViewProps.source.uri)
        expect(url.searchParams.get('oauth_redirect_url')).toBe(launcher)
        expect(url.searchParams.has('step')).toBe(false)
      }
    )

    it('passes a malformed app launcher URL to the Connector as given', async () => {
      render(<QuilttConnector {...defaultProps} appLauncherUrl="%E0%A4%A" />)

      await waitFor(() => {
        expect(capturedWebViewProps).toBeTruthy()
      })

      const url = new URL(capturedWebViewProps.source.uri)
      expect(url.searchParams.get('oauth_redirect_url')).toBe('%E0%A4%A')
    })
  })
})
