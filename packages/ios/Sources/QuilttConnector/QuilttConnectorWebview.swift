// swift-tools-version: 5.9
// The swift-tools-version declares the minimum version of Swift required to build this package.

@preconcurrency import Foundation
@preconcurrency import WebKit

#if canImport(UIKit)
    import UIKit
#endif

class QuilttConnectorWebview: WKWebView, WKNavigationDelegate {
    public var config: QuilttConnectorConfiguration?
    public var token: String?
    public var onEvent: ConnectorSDKOnEventCallback?
    public var onExit: ConnectorSDKOnEventExitCallback?
    public var onExitSuccess: ConnectorSDKOnExitSuccessCallback?
    public var onExitAbort: ConnectorSDKOnExitAbortCallback?
    public var onExitError: ConnectorSDKOnExitErrorCallback?

    private var loaded = false

    // Outlives pages: once handed a token, the Connector may resume that session on its
    // own, so a later page without a session still has to sign it out. An explicit
    // sign-out counts too: the session may be one the user started inside the Connector.
    private var handedToken = false

    lazy var evaluateScript: (String) -> Void = { [weak self] script in
        self?.evaluateJavaScript(script)
    }

    public init() {
        let webConfiguration = WKWebViewConfiguration()
        super.init(frame: .zero, configuration: webConfiguration)

        // Configure JavaScript based on iOS version
        if #available(iOS 14.0, macOS 11.0, *) {
            self.configuration.defaultWebpagePreferences.allowsContentJavaScript = true
        } else {
            self.configuration.preferences.javaScriptEnabled = true
        }

        // Skip scrollView setup during testing/macOS
        #if os(iOS)
            // Explicitly access WKWebView's scrollView property
            (self as WKWebView).scrollView.isScrollEnabled = true
            self.isMultipleTouchEnabled = false
        #endif
        // Enable isInspectable to debug webview
        //  if #available(iOS 16.4, *) {
        //  self.isInspectable = true
        //  }
        self.navigationDelegate = self  // to manage navigation behavior for the webview.
    }

    required init?(coder: NSCoder) {
        super.init(coder: coder)
    }

    @discardableResult
    public func load(
        token: String? = nil,
        config: QuilttConnectorConfiguration,
        onEvent: ConnectorSDKOnEventCallback? = nil,
        onExit: ConnectorSDKOnEventExitCallback? = nil,
        onExitSuccess: ConnectorSDKOnExitSuccessCallback? = nil,
        onExitAbort: ConnectorSDKOnExitAbortCallback? = nil,
        onExitError: ConnectorSDKOnExitErrorCallback? = nil
    ) -> WKNavigation? {
        self.token = token
        self.config = config
        self.loaded = false
        self.onEvent = onEvent
        self.onExit = onExit
        self.onExitSuccess = onExitSuccess
        self.onExitAbort = onExitAbort
        self.onExitError = onExitError

        // Apply smart URL encoding to the app launcher URL
        let safeAppLauncherUrl = URLUtils.smartEncodeURIComponent(config.appLauncherUrl)

        // Build the URL components
        var urlComponents = URLComponents()
        urlComponents.scheme = "https"
        urlComponents.host = "\(config.connectorId).quiltt.app"

        // Create query items
        var queryItems = [
            URLQueryItem(name: "mode", value: "webview"),
            URLQueryItem(name: "agent", value: "ios-\(quilttSdkVersion)"),
        ]

        // Handle the app launcher URL with special care
        if URLUtils.isEncoded(safeAppLauncherUrl) {
            // If already encoded, decode once to prevent double encoding
            let decodedOnce = safeAppLauncherUrl.removingPercentEncoding ?? safeAppLauncherUrl
            queryItems.append(URLQueryItem(name: "app_launcher_url", value: decodedOnce))
        } else {
            queryItems.append(URLQueryItem(name: "app_launcher_url", value: safeAppLauncherUrl))
        }

        // Add theme mode if provided
        if let themeMode = config.themeMode {
            queryItems.append(URLQueryItem(name: "theme_mode", value: themeMode))
        }

        urlComponents.queryItems = queryItems

        if let url = urlComponents.url {
            let sdkAgent = TelemetryUtils.getSDKAgent(
                sdkVersion: quilttSdkVersion,
                platformInfo: TelemetryUtils.getRuntimePlatformInfo()
            )
            var req = URLRequest(url: url)
            req.setValue(sdkAgent, forHTTPHeaderField: "Quiltt-SDK-Agent")
            return super.load(req)
        }
        return nil
    }

    /**
     Intercepts navigation actions to handle Quiltt events, render allowed content,
     or open OAuth URLs in an external browser.

     https://developer.apple.com/documentation/webkit/wknavigationdelegate/1455641-webview
     */
    public func webView(
        _ webView: WKWebView,
        decidePolicyFor navigationAction: WKNavigationAction,
        decisionHandler: @escaping (WKNavigationActionPolicy) -> Void
    ) {
        if let url = navigationAction.request.url {
            // Intercept the URL here
            print("Intercepted URL: \(url)")
            if isQuilttEvent(url) {
                handleQuilttEvent(url)
                decisionHandler(.cancel)
                return
            }
            if shouldRender(url) {
                decisionHandler(.allow)
                return
            }
            handleOAuthUrl(url)
            decisionHandler(.cancel)
            return
        } else {
            decisionHandler(.cancel)
            return
        }
    }

    /// A new page may not be listening yet, and the options script would record a message
    /// it missed as delivered, so changes wait for that page's `Load`.
    public func webView(_ webView: WKWebView, didCommit navigation: WKNavigation!) {
        loaded = false
    }

    /// Hands a new session token, or nil to sign out, to the loaded Connector.
    public func authenticate(_ token: String?) {
        self.token = token
        if token == nil {
            handedToken = true
        }
        // Delivered even if the page already has the same options: the session may have
        // changed inside the Connector since.
        if loaded {
            initInjectJavaScript(resend: true)
        }
    }

    private func handleQuilttEvent(_ url: URL) {
        let urlComponents = URLComponents(string: url.absoluteString)
        let connectorId = config?.connectorId
        let profileId = urlComponents?.queryItems?.first(where: { $0.name == "profileId" })?.value
        let connectionId = urlComponents?.queryItems?.first(where: { $0.name == "connectionId" })?
            .value
        let metaData = ConnectorSDKCallbackMetadata(
            connectorId: connectorId!, profileId: profileId, connectionId: connectionId)
        print("handleQuilttEvent \(url)")
        switch url.host {
        case "Load":
            loaded = true
            initInjectJavaScript()
            self.onEvent?(ConnectorSDKEventType.Load, metaData)
            break
        case "ExitAbort":
            clearLocalStorage()
            self.onEvent?(ConnectorSDKEventType.ExitAbort, metaData)
            self.onExit?(ConnectorSDKEventType.ExitAbort, metaData)
            self.onExitAbort?(metaData)
            break
        case "ExitError":
            clearLocalStorage()
            self.onEvent?(ConnectorSDKEventType.ExitError, metaData)
            self.onExit?(ConnectorSDKEventType.ExitError, metaData)
            self.onExitError?(metaData)
            break
        case "ExitSuccess":
            clearLocalStorage()
            self.onEvent?(ConnectorSDKEventType.ExitSuccess, metaData)
            self.onExit?(ConnectorSDKEventType.ExitSuccess, metaData)
            self.onExitSuccess?(metaData)
            break
        case "Authenticate":
            // Not used in mobile but leaving breadcrumb here.
            print("Authenticate \(String(describing: profileId))")
            break
        case "Navigate":
            if let urlc = URLComponents(string: url.absoluteString),
                let navigateUrlItem = urlc.queryItems?.first(where: { $0.name == "url" }),
                let navigateUrlString = navigateUrlItem.value
            {
                handleNavigateUrl(navigateUrlString)
            } else {
                print("Navigate URL missing from request")
            }
            break
        default:
            print("unhandled event \(url.absoluteString)")
        }
    }

    private func handleNavigateUrl(_ navigateUrlString: String) {
        if let resolved = URLUtils.resolveUrl(navigateUrlString),
           let url = URL(string: resolved)
        {
            handleOAuthUrl(url)
        } else {
            print("Failed to parse OAuth URL after decoding attempts: \(navigateUrlString)")
        }
    }

    private func initInjectJavaScript(resend: Bool = false) {
        guard let config = config else { return }
        let options = QuilttConnectorOptions.message(
            connectorId: config.connectorId,
            token: token,
            handedToken: handedToken,
            connectionId: config.connectionId,
            institution: config.institution
        )
        if token != nil {
            handedToken = true
        }
        if let script = QuilttConnectorOptions.script(
            connectorId: config.connectorId, options: options, resend: resend)
        {
            evaluateScript(script)
        }
    }

    private func clearLocalStorage() {
        let script = "localStorage.clear()"
        self.evaluateJavaScript(script)
    }

    private func shouldRender(_ url: URL) -> Bool {
        if isQuilttEvent(url) {
            return false
        }
        return true
    }

    func handleOAuthUrl(_ oauthUrl: URL) {
        // Check if URL uses HTTPS scheme using the URL object's normalized scheme property
        guard oauthUrl.scheme?.lowercased() == "https" else {
            print("handleOAuthUrl - Skipping non-HTTPS URL: \(oauthUrl)")
            return
        }

        #if canImport(UIKit) && os(iOS)
            // Attempt to open the URL directly without a preflight check, since
            // the `open` completion handler below reports success/failure authoritatively.
            if #available(iOS 10.0, *) {
                UIApplication.shared.open(oauthUrl, options: [:]) { success in
                    if !success {
                        print("handleOAuthUrl - Failed to open URL: \(oauthUrl)")
                        self.fireOAuthFailure()
                    }
                }
            } else {
                let opened = UIApplication.shared.openURL(oauthUrl)
                if !opened {
                    print("handleOAuthUrl - Failed to open URL: \(oauthUrl)")
                    fireOAuthFailure()
                }
            }
        #else
            // For non-iOS platforms (used only during testing)
            print("[TEST MODE] Would open URL: \(oauthUrl)")
        #endif
    }

    func fireOAuthFailure() {
        guard let connectorId = config?.connectorId else { return }
        let metadata = ConnectorSDKCallbackMetadata(
            connectorId: connectorId,
            profileId: nil,
            connectionId: nil
        )
        onEvent?(ConnectorSDKEventType.ExitError, metadata)
        onExit?(ConnectorSDKEventType.ExitError, metadata)
        onExitError?(metadata)
    }

    private func isQuilttEvent(_ url: URL) -> Bool {
        return url.absoluteString.hasPrefix("quilttconnector://")
    }
}

/// Builds the `Options` message and script that hand the session to the Connector.
///
/// The Connector reads `token`, `connectionId` and `institution` only from an `Options`
/// message, never from the URL, and replaces all three on every message.
enum QuilttConnectorOptions {
    /// A token that went away is sent as null, which signs the Connector out. With no
    /// token to hand or take back, `token` is left out so the Connector's own sign-in
    /// is untouched.
    static func message(
        connectorId: String,
        token: String?,
        handedToken: Bool,
        connectionId: String?,
        institution: String?
    ) -> [String: Any] {
        var options: [String: Any] = [
            "source": "quiltt",
            "type": "Options",
            "connectorId": connectorId,
        ]
        if let token = token {
            options["token"] = token
        } else if handedToken {
            options["token"] = NSNull()
        }
        if let connectionId = connectionId {
            options["connectionId"] = connectionId
        }
        if let institution = institution {
            options["institution"] = institution
        }
        return options
    }

    /// The script runs in whichever page is on screen, so it refuses to hand the session
    /// to anything but the Connector origin. Each message remounts the Connector, so unless
    /// `resend` is set, a page only hears about options it does not have yet. JSON keeps
    /// any quote in a value from breaking out of the script.
    static func script(
        connectorId: String, options: [String: Any], resend: Bool = false
    ) -> String? {
        guard let origin = json("https://\(connectorId).quiltt.app"),
            let encoded = json(options)
        else { return nil }
        let skip = resend ? "false" : "window.__quilttOptions === serialized"
        return """
            (function () {
              if (window.location.origin !== \(origin)) {
                return;
              }
              var options = \(encoded);
              var serialized = JSON.stringify(options);
              if (\(skip)) {
                return;
              }
              window.__quilttOptions = serialized;
              window.postMessage(options);
            })();
            """
    }

    private static func json(_ value: Any) -> String? {
        guard
            let data = try? JSONSerialization.data(
                withJSONObject: value, options: [.sortedKeys, .fragmentsAllowed])
        else { return nil }
        return String(data: data, encoding: .utf8)
    }
}
