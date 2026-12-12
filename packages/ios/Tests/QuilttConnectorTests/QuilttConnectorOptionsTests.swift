import WebKit
import XCTest

@testable import QuilttConnector

// Mirrors the Connector's token, authenticate, connect and reconnect specs.
final class QuilttConnectorOptionsTests: XCTestCase {
    private let connectConfig = QuilttConnectorConnectConfiguration(
        connectorId: "test-connector",
        appLauncherUrl: "https://example.com/callback",
        institution: "institution_test"
    )

    private let reconnectConfig = QuilttConnectorReconnectConfiguration(
        connectorId: "test-connector",
        appLauncherUrl: "https://example.com/callback",
        connectionId: "connection_reconnect"
    )

    private func options(in script: String?) -> [String: Any]? {
        guard let script = script,
            let start = script.range(of: "var options = "),
            let end = script.range(of: ";\n", range: start.upperBound..<script.endIndex)
        else { return nil }
        let json = Data(script[start.upperBound..<end.lowerBound].utf8)
        return (try? JSONSerialization.jsonObject(with: json)) as? [String: Any]
    }

    @MainActor
    private func sendLoad(_ webView: QuilttConnectorWebview) {
        let action = OptionsNavigationAction(
            request: URLRequest(url: URL(string: "quilttconnector://Load")!))
        webView.webView(webView, decidePolicyFor: action) { _ in }
    }

    @MainActor
    private func webView(
        token: String?,
        config: QuilttConnectorConfiguration,
        scripts: @escaping (String) -> Void
    ) -> QuilttConnectorWebview {
        let webView = QuilttConnectorWebview()
        webView.evaluateScript = scripts
        webView.load(token: token, config: config)
        return webView
    }

    // MARK: - Message

    func testMessage_connect_handsTokenAndInstitution() {
        let message = QuilttConnectorOptions.message(
            connectorId: "test-connector", token: "test-token", handedToken: false,
            connectionId: nil, institution: "institution_test")

        XCTAssertEqual(message["source"] as? String, "quiltt")
        XCTAssertEqual(message["type"] as? String, "Options")
        XCTAssertEqual(message["token"] as? String, "test-token")
        XCTAssertEqual(message["connectorId"] as? String, "test-connector")
        XCTAssertEqual(message["institution"] as? String, "institution_test")
        XCTAssertNil(message["connectionId"])
    }

    func testMessage_withoutASession_leavesTokenOut() {
        let message = QuilttConnectorOptions.message(
            connectorId: "test-connector", token: nil, handedToken: false,
            connectionId: nil, institution: nil)

        // Null would sign out a session the Connector resumed itself.
        XCTAssertNil(message["token"])
    }

    func testMessage_afterHandingAToken_sendsNullToSignOut() {
        let message = QuilttConnectorOptions.message(
            connectorId: "test-connector", token: nil, handedToken: true,
            connectionId: "connection_reconnect", institution: nil)

        XCTAssertTrue(message["token"] is NSNull)
        XCTAssertEqual(message["connectionId"] as? String, "connection_reconnect")
    }

    // MARK: - Script

    func testScript_postsOnlyToTheConnectorOriginOncePerPage() throws {
        let script = try XCTUnwrap(
            QuilttConnectorOptions.script(
                connectorId: "test-connector", options: ["type": "Options"]))

        // A function scope lets the script run again in the same page.
        XCTAssertTrue(script.hasPrefix("(function () {"))
        XCTAssertTrue(
            script.contains("window.location.origin !== \"https:\\/\\/test-connector.quiltt.app\""))
        XCTAssertTrue(script.contains("if (window.__quilttOptions === serialized)"))
        XCTAssertTrue(script.contains("window.postMessage(options);"))
    }

    func testScript_keepsQuotesInValuesFromBreakingTheScript() {
        let institution = "O'Brien \"Federal\"</script>"
        let script = QuilttConnectorOptions.script(
            connectorId: "test-connector", options: ["institution": institution])

        XCTAssertFalse(script?.contains("'Brien \"") ?? true)
        XCTAssertEqual(options(in: script)?["institution"] as? String, institution)
    }

    // MARK: - Web view

    @MainActor
    func testLoad_connect_handsTokenAndInstitution() {
        var scripts: [String] = []
        let view = webView(token: "test-token", config: connectConfig) { scripts.append($0) }
        XCTAssertTrue(scripts.isEmpty)

        sendLoad(view)

        let sent = options(in: scripts.last)
        XCTAssertEqual(sent?["token"] as? String, "test-token")
        XCTAssertEqual(sent?["institution"] as? String, "institution_test")
        XCTAssertNil(sent?["connectionId"])
    }

    @MainActor
    func testLoad_reconnect_handsTokenAndConnectionId() {
        var scripts: [String] = []
        let view = webView(token: "test-token", config: reconnectConfig) { scripts.append($0) }

        sendLoad(view)

        let sent = options(in: scripts.last)
        XCTAssertEqual(sent?["token"] as? String, "test-token")
        XCTAssertEqual(sent?["connectionId"] as? String, "connection_reconnect")
    }

    @MainActor
    func testLoad_reconnectAfterConnect_sendsOnlyTheReconnectOptions() {
        var scripts: [String] = []
        let view = webView(token: "test-token", config: connectConfig) { scripts.append($0) }
        sendLoad(view)

        view.load(token: "test-token", config: reconnectConfig)
        sendLoad(view)

        let sent = options(in: scripts.last)
        XCTAssertEqual(sent?["connectionId"] as? String, "connection_reconnect")
        XCTAssertNil(sent?["institution"])
    }

    @MainActor
    func testAuthenticate_beforeLoad_waitsForLoad() {
        var scripts: [String] = []
        let view = webView(token: nil, config: reconnectConfig) { scripts.append($0) }

        view.authenticate("late-token")
        XCTAssertTrue(scripts.isEmpty)

        sendLoad(view)
        XCTAssertEqual(options(in: scripts.last)?["token"] as? String, "late-token")
    }

    @MainActor
    func testAuthenticate_afterLoad_handsTokenWithTheReconnectOptions() {
        var scripts: [String] = []
        let view = webView(token: nil, config: reconnectConfig) { scripts.append($0) }
        sendLoad(view)
        XCTAssertNil(options(in: scripts.last)?["token"])

        view.authenticate("late-token")

        // Options replace all three fields, so the Connection ID goes along.
        let sent = options(in: scripts.last)
        XCTAssertEqual(sent?["token"] as? String, "late-token")
        XCTAssertEqual(sent?["connectionId"] as? String, "connection_reconnect")
    }

    @MainActor
    func testAuthenticate_withNilAfterAToken_signsTheConnectorOut() {
        var scripts: [String] = []
        let view = webView(token: "test-token", config: reconnectConfig) { scripts.append($0) }
        sendLoad(view)

        view.authenticate(nil)

        XCTAssertTrue(options(in: scripts.last)?["token"] is NSNull)
    }

    @MainActor
    func testSignOut_survivesANewPage() {
        var scripts: [String] = []
        let view = webView(token: "test-token", config: connectConfig) { scripts.append($0) }
        sendLoad(view)

        // The next page may resume the session the last one was handed.
        view.load(token: nil, config: connectConfig)
        sendLoad(view)

        XCTAssertTrue(options(in: scripts.last)?["token"] is NSNull)
    }

    @MainActor
    func testConnector_authenticateAfterConnect_updatesTheOpenConnector() throws {
        let connector = QuilttConnector()
        let view = try XCTUnwrap(connector.connect(config: connectConfig) as? QuilttConnectorWebview)
        var scripts: [String] = []
        view.evaluateScript = { scripts.append($0) }
        sendLoad(view)

        connector.authenticate(token: "test-token")
        XCTAssertEqual(options(in: scripts.last)?["token"] as? String, "test-token")

        connector.authenticate(token: nil)
        XCTAssertTrue(options(in: scripts.last)?["token"] is NSNull)
    }
}

private final class OptionsNavigationAction: WKNavigationAction {
    private let stubRequest: URLRequest

    init(request: URLRequest) {
        self.stubRequest = request
        super.init()
    }

    override var request: URLRequest { stubRequest }
}
