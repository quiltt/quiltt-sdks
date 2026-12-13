package app.quiltt.connector

import android.content.Context

class QuilttConnector(context: Context) {
    private var webView: QuilttConnectorWebView = QuilttConnectorWebView(context)
    @Volatile
    private var token: String? = null

    /**
     * Sets the session token. Called after `connect` or `reconnect`, it updates the open
     * Connector as well; passing null after a token signs the Connector out.
     */
    @Synchronized
    fun authenticate(token: String?) {
        // Synchronized so the stored token and the update sent to the Connector stay in
        // the same order when apps call from several threads.
        this.token = token
        webView.authenticate(token)
    }

    fun connect(
        config: QuilttConnectorConnectConfiguration,
        onEvent: ConnectorSDKOnEventCallback? = null,
        onExit: ConnectorSDKOnEventExitCallback? = null,
        onExitSuccess: ConnectorSDKOnExitSuccessCallback? = null,
        onExitAbort: ConnectorSDKOnExitAbortCallback? = null,
        onExitError: ConnectorSDKOnExitErrorCallback? = null
    ): QuilttConnectorWebView {
        webView.load(token, config, onEvent, onExit, onExitSuccess, onExitAbort, onExitError)
        return webView
    }

    fun reconnect(
        config: QuilttConnectorReconnectConfiguration,
        onEvent: ConnectorSDKOnEventCallback? = null,
        onExit: ConnectorSDKOnEventExitCallback? = null,
        onExitSuccess: ConnectorSDKOnExitSuccessCallback? = null,
        onExitAbort: ConnectorSDKOnExitAbortCallback? = null,
        onExitError: ConnectorSDKOnExitErrorCallback? = null
    ): QuilttConnectorWebView {
        webView.load(token, config, onEvent, onExit, onExitSuccess, onExitAbort, onExitError)
        return webView
    }
}