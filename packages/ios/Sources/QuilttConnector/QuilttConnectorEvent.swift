import Foundation

/// Why an `ExitError` happened. `code` is passed through as the Connector sent it, so it can be
/// a code this SDK version does not know, such as `feature_not_enabled`.
public struct ConnectorSDKCallbackError: Equatable {
    public let code: String
    public let message: String

    public init(code: String, message: String) {
        self.code = code
        self.message = message
    }
}

public struct ConnectorSDKCallbackMetadata {
    public let connectorId: String
    public let profileId: String?
    public let connectionId: String?
    /// Set on `ExitError` when the Connector reports a reason.
    public let error: ConnectorSDKCallbackError?

    public init(
        connectorId: String,
        profileId: String?,
        connectionId: String?,
        error: ConnectorSDKCallbackError? = nil
    ) {
        self.connectorId = connectorId
        self.profileId = profileId
        self.connectionId = connectionId
        self.error = error
    }
}

public typealias ConnectorSDKOnEventCallback = (ConnectorSDKEventType, ConnectorSDKCallbackMetadata)
    -> Void
public typealias ConnectorSDKOnEventExitCallback = (
    ConnectorSDKEventType, ConnectorSDKCallbackMetadata
) -> Void

public typealias ConnectorSDKOnExitSuccessCallback = (ConnectorSDKCallbackMetadata) -> Void
public typealias ConnectorSDKOnExitAbortCallback = (ConnectorSDKCallbackMetadata) -> Void
public typealias ConnectorSDKOnExitErrorCallback = (ConnectorSDKCallbackMetadata) -> Void

public enum ConnectorSDKEventType: String {
    case Load = "loaded"
    case ExitSuccess = "exited.successful"
    case ExitAbort = "exited.aborted"
    case ExitError = "exited.errored"
}
