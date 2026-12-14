// swift-tools-version: 5.9
// The swift-tools-version declares the minimum version of Swift required to build this package.

import Foundation
import WebKit

public class QuilttConnector {
    private var webview: QuilttConnectorWebview?
    private var token: String?
    private var connectorId: String?
    private var connectionId: String?
    private let tokenLock = NSLock()

    public init() {
        webview = QuilttConnectorWebview.init()
    }

    /// Sets the session token. Called after `connect` or `reconnect`, it updates the open
    /// Connector as well; passing nil after a token signs the Connector out.
    public func authenticate(token: String?) {
        // Locked so the stored token and the update sent to the Connector stay in the same
        // order when apps call from several threads.
        tokenLock.lock()
        self.token = token
        webview?.authenticate(token)
        tokenLock.unlock()
    }

    public func connect(
        config: QuilttConnectorConnectConfiguration,
        onEvent: ConnectorSDKOnEventCallback? = nil,
        onExit: ConnectorSDKOnEventExitCallback? = nil,
        onExitSuccess: ConnectorSDKOnExitSuccessCallback? = nil,
        onExitAbort: ConnectorSDKOnExitAbortCallback? = nil,
        onExitError: ConnectorSDKOnExitErrorCallback? = nil
    ) -> WKWebView {
        webview!.load(
            token: currentToken(),
            config: config,
            onEvent: onEvent,
            onExit: onExit,
            onExitSuccess: onExitSuccess,
            onExitAbort: onExitAbort,
            onExitError: onExitError)
        return webview!
    }

    public func reconnect(
        config: QuilttConnectorReconnectConfiguration,
        onEvent: ConnectorSDKOnEventCallback? = nil,
        onExit: ConnectorSDKOnEventExitCallback? = nil,
        onExitSuccess: ConnectorSDKOnExitSuccessCallback? = nil,
        onExitAbort: ConnectorSDKOnExitAbortCallback? = nil,
        onExitError: ConnectorSDKOnExitErrorCallback? = nil
    ) -> WKWebView {
        webview!.load(
            token: currentToken(),
            config: config,
            onEvent: onEvent,
            onExit: onExit,
            onExitSuccess: onExitSuccess,
            onExitAbort: onExitAbort,
            onExitError: onExitError)
        return webview!
    }

    private func currentToken() -> String? {
        tokenLock.lock()
        defer { tokenLock.unlock() }
        return token
    }
}
