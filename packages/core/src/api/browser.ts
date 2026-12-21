interface CallbackManager {
  onEvent(callback: ConnectorSDKOnEventCallback): void
  onOpen(callback: ConnectorSDKOnOpenCallback): void
  onLoad(callback: ConnectorSDKOnLoadCallback): void
  onExit(callback: ConnectorSDKOnEventExitCallback): void
  onExitSuccess(callback: ConnectorSDKOnExitSuccessCallback): void
  onExitAbort(callback: ConnectorSDKOnExitAbortCallback): void
  onExitError(callback: ConnectorSDKOnExitErrorCallback): void

  // Because it's well within React behavior to try to register a billion functions
  offEvent(callback: ConnectorSDKOnEventCallback): void
  offOpen(callback: ConnectorSDKOnOpenCallback): void
  offLoad(callback: ConnectorSDKOnLoadCallback): void
  offExit(callback: ConnectorSDKOnEventExitCallback): void
  offExitSuccess(callback: ConnectorSDKOnExitSuccessCallback): void
  offExitAbort(callback: ConnectorSDKOnExitAbortCallback): void
  offExitError(callback: ConnectorSDKOnExitErrorCallback): void
}

/**
 * Browser-side interface for the Quiltt Connector global.
 */
export interface ConnectorSDK extends CallbackManager {
  authenticate(token: string | null | undefined): void
  connect(connectorId: string, options?: ConnectorSDKConnectOptions): ConnectorSDKConnector
  reconnect(connectorId: string, options: ConnectorSDKReconnectOptions): ConnectorSDKConnector

  reset(): void // For Test and Development Use
  resetConnector: (connectorId: string) => void // For forcing a reset of a specific connector
}

/**
 * A single initialized Connector instance.
 */
export interface ConnectorSDKConnector extends CallbackManager {
  open(): void
}

/**
 * Types for optional callbacks in the ConnectorSDK.
 *
 * Leaf event nodes return only metadata.
 * Internal nodes return both event type and metadata.
 */
export type ConnectorSDKCallbacks = {
  onEvent?: ConnectorSDKOnEventCallback
  onOpen?: ConnectorSDKOnOpenCallback
  onLoad?: ConnectorSDKOnLoadCallback
  onExit?: ConnectorSDKOnEventExitCallback
  onExitSuccess?: ConnectorSDKOnExitSuccessCallback
  onExitAbort?: ConnectorSDKOnExitAbortCallback
  onExitError?: ConnectorSDKOnExitErrorCallback
}

/**
 * Callback function to handle all events from the Connector.
 * @param type - The type of event that was emitted
 * @param metadata - Metadata about the event that was emitted
 */
export type ConnectorSDKOnEventCallback = (
  /** The type of event that was emitted */
  type: ConnectorSDKEventType,
  /** The metadata from the event */
  metadata: ConnectorSDKCallbackMetadata
) => void

/** Callback function to handle the Open event */
export type ConnectorSDKOnOpenCallback = (metadata: ConnectorSDKCallbackMetadata) => void

/** Callback function to handle the Load event */
export type ConnectorSDKOnLoadCallback = (metadata: ConnectorSDKCallbackMetadata) => void

/** Callback function to handle all Exit events */
export type ConnectorSDKOnEventExitCallback = (
  type: ConnectorSDKEventType,
  metadata: ConnectorSDKCallbackMetadata
) => void

/** Callback function to handle the ExitSuccess event */
export type ConnectorSDKOnExitSuccessCallback = (metadata: ConnectorSDKCallbackMetadata) => void

/** Callback function to handle the ExitAbort event */
export type ConnectorSDKOnExitAbortCallback = (metadata: ConnectorSDKCallbackMetadata) => void

/** Callback function to handle the ExitError event */
export type ConnectorSDKOnExitErrorCallback = (metadata: ConnectorSDKCallbackMetadata) => void

/**
 * Enum representing the different types of events emitted by the Connector.
 */
export enum ConnectorSDKEventType {
  /** The Connector modal has been opened */
  Open = 'opened',

  /** The Connector has loaded successfully */
  Load = 'loaded',

  /** The end-user successfully completed the flow */
  ExitSuccess = 'exited.successful',

  /** The end-user exited the Connector before completing the flow */
  ExitAbort = 'exited.aborted',

  /** The end-user experienced an error during the flow */
  ExitError = 'exited.errored',
}

/**
 * Why the Connector could not start.
 *
 * - `preflight_failed`: the Connector document could not be reached, or it
 *   answered with an unexpected HTTP status.
 * - `asset_load_failed`: the document loaded, but a required JavaScript asset
 *   (the module entry, a statically imported chunk, or a `modulepreload`
 *   dependency) could not be fetched.
 * - `webview_failed`: the WebView reported a load or main-frame HTTP error.
 * - `startup_timeout`: the Connector never completed its `Load` handshake.
 */
export type ConnectorSDKStartupErrorCode =
  | 'preflight_failed'
  | 'asset_load_failed'
  | 'webview_failed'
  | 'startup_timeout'

/**
 * Why the Connector could not be given a session.
 *
 * - `session_unavailable`: the host app's Session token could not be verified
 *   before the Connector started, or the React Native SDK has no usable session
 *   for it.
 */
export type ConnectorSDKSessionErrorCode = 'session_unavailable'

/**
 * Why the Connector could not open the institution it was given.
 *
 * - `feature_not_enabled`: the requested institution needs a feature that is
 *   not enabled for the integrator.
 * - `institution_unresolvable`: the institution could not be resolved.
 */
export type ConnectorSDKInstitutionErrorCode = 'feature_not_enabled' | 'institution_unresolvable'

/**
 * Every code an `ExitError` can carry. The Connector may add codes after an
 * SDK ships, so unknown strings are preserved as-is rather than coerced.
 */
export type ConnectorSDKCallbackErrorCode =
  | ConnectorSDKStartupErrorCode
  | ConnectorSDKSessionErrorCode
  | ConnectorSDKInstitutionErrorCode
  | (string & {})

const CONNECTOR_SDK_ERROR_MESSAGES = new Map<string, string>([
  ['feature_not_enabled', 'The requested institution requires a feature that is not enabled.'],
  ['institution_unresolvable', 'The requested institution could not be found.'],
  ['session_unavailable', 'The session could not be verified.'],
  ['preflight_failed', 'The Connector could not be reached.'],
  ['asset_load_failed', 'A required Connector asset could not be loaded.'],
  ['webview_failed', 'The Connector could not be displayed.'],
  ['startup_timeout', 'The Connector did not finish loading.'],
])

const DEFAULT_CONNECTOR_SDK_ERROR_MESSAGE =
  'The Connector could not open the requested institution.'

/**
 * Human-readable message for an `ExitError` code. Unknown codes get a generic
 * message until an SDK release adds one.
 */
export const getConnectorSDKErrorMessage = (code: ConnectorSDKCallbackErrorCode): string =>
  CONNECTOR_SDK_ERROR_MESSAGES.get(code) ?? DEFAULT_CONNECTOR_SDK_ERROR_MESSAGE

/**
 * Structured reason attached to an `ExitError` when the Connector failed to
 * start or could not open the institution. Older clients ignore it; new clients can use `code` to tell an
 * unrecoverable asset failure apart from a transient timeout.
 */
export type ConnectorSDKCallbackError = {
  /** Machine-readable failure class */
  code: ConnectorSDKCallbackErrorCode
  /** Human-readable failure description */
  message: string
  /** HTTP status when the failure came from a response */
  statusCode?: number
  /** Asset or document URL involved in the failure, when known */
  url?: string
}

/**
 * Metadata about a Connector event.
 */
export type ConnectorSDKCallbackMetadata = {
  /** The ID of the Connector that emitted the event */
  connectorId: string
  /** The ID of the authenticated Profile */
  profileId?: string
  /** The ID of the Connection that was created or reconnected */
  connectionId?: string
  /** The Connector Session Object */
  connectorSession?: {
    id: string
  }
  /**
   * The name of the Institution the end-user selected, on exit events. Sent
   * only when exit metadata is enabled for the Environment.
   */
  institutionName?: string
  /**
   * The text the end-user searched for Institutions with, on exit events. Sent
   * only when exit metadata is enabled for the Environment.
   */
  institutionSearchTerm?: string
  /**
   * Present on `ExitError` when the Connector reports a reason, such as a
   * startup failure or an institution it could not open.
   */
  error?: ConnectorSDKCallbackError
}

/**
 * Options for the standard Connect flow.
 */
export type ConnectorSDKConnectOptions = ConnectorSDKCallbacks & {
  /** The Institution ID or search term to connect */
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
}

/**
 * Options for the Reconnect flow.
 */
export type ConnectorSDKReconnectOptions = ConnectorSDKCallbacks & {
  /** The ID of the Connection to reconnect */
  connectionId: string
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
}

/**
 * Options to initialize the Connector.
 *
 * @remarks
 * TODO: refactor into a union type - it's either or. Union types only allow direct access to
 * properties that exist on all branches, not properties unique to individual branches.
 */
export type ConnectorSDKConnectorOptions = ConnectorSDKCallbacks & {
  /** The Institution ID or search term to connect */
  institution?: string
  /** The ID of the Connection to reconnect */
  connectionId?: string
  /** The nonce to use for the script tag */
  nonce?: string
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
}
