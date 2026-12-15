package app.quiltt.connector

/**
 * Why an `ExitError` happened. [code] is passed through as the Connector sent it, so it can be a
 * code this SDK version does not know, such as `feature_not_enabled`.
 */
data class ConnectorSDKCallbackError(
    val code: String,
    val message: String
)

data class ConnectorSDKCallbackMetadata(
    val connectorId: String,
    val profileId: String?,
    val connectionId: String?,
    /** Set on `ExitError` when the Connector reports a reason. */
    val error: ConnectorSDKCallbackError? = null
)

typealias ConnectorSDKOnEventCallback = (ConnectorSDKEventType, ConnectorSDKCallbackMetadata) -> Unit
typealias ConnectorSDKOnEventExitCallback = (ConnectorSDKEventType, ConnectorSDKCallbackMetadata) -> Unit

typealias ConnectorSDKOnExitSuccessCallback = (ConnectorSDKCallbackMetadata) -> Unit
typealias ConnectorSDKOnExitAbortCallback = (ConnectorSDKCallbackMetadata) -> Unit
typealias ConnectorSDKOnExitErrorCallback = (ConnectorSDKCallbackMetadata) -> Unit

enum class ConnectorSDKEventType(val value: String) {
    Load("loaded"),
    ExitSuccess("exited.successful"),
    ExitAbort("exited.aborted"),
    ExitError("exited.errored")
}