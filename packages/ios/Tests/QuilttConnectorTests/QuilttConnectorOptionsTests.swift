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

    @MainActor
    private func drainMainQueue() {
        let drained = expectation(description: "main queue drained")
        DispatchQueue.main.async { drained.fulfill() }
        wait(for: [drained], timeout: 1)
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

    // MARK: - Script, run in JavaScriptCore

    func testScript_postsOnlyToTheConnectorOrigin() {
        let script = optionsScript(token: "test-token")

        let connector = FakePage(origin: "https://test-connector.quiltt.app")
        connector.run(script)
        let foreign = FakePage(origin: "https://bank.example")
        foreign.run(script)

        XCTAssertEqual(connector.posted.map { $0["token"] as? String }, ["test-token"])
        XCTAssertTrue(foreign.posted.isEmpty)
        XCTAssertTrue(connector.errors.isEmpty, connector.errors.joined(separator: "\n"))
    }

    func testScript_postsTheSameOptionsOncePerPage() {
        let script = optionsScript(token: "test-token")
        let page = FakePage(origin: "https://test-connector.quiltt.app")

        page.run(script)
        page.run(script)

        XCTAssertEqual(page.posted.count, 1)
    }

    func testScript_aFreshPageGetsTheOptionsAgain() {
        let script = optionsScript(token: "test-token")

        let before = FakePage(origin: "https://test-connector.quiltt.app")
        before.run(script)
        let after = FakePage(origin: "https://test-connector.quiltt.app")
        after.run(script)

        XCTAssertEqual(before.posted.count, 1)
        XCTAssertEqual(after.posted.count, 1)
    }

    @MainActor
    func testScript_postsChangedTokensAndSignOut() {
        var scripts: [String] = []
        let view = webView(token: "test-token", config: connectConfig) { scripts.append($0) }
        sendLoad(view)
        view.authenticate("next-token")
        view.authenticate(nil)

        let page = FakePage(origin: "https://test-connector.quiltt.app")
        scripts.forEach { page.run($0) }

        let posted = page.posted
        XCTAssertEqual(posted.count, 3)
        XCTAssertEqual(posted.first?["token"] as? String, "test-token")
        XCTAssertEqual(posted.dropFirst().first?["token"] as? String, "next-token")
        XCTAssertTrue(posted.last?["token"] is NSNull)
    }

    private func optionsScript(token: String?) -> String? {
        QuilttConnectorOptions.script(
            connectorId: "test-connector",
            options: QuilttConnectorOptions.message(
                connectorId: "test-connector", token: token, handedToken: false,
                connectionId: nil, institution: nil))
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
    func testAuthenticate_fromABackgroundThread_deliversOnTheMainThread() {
        var scripts: [String] = []
        let view = webView(token: nil, config: connectConfig) { scripts.append($0) }
        sendLoad(view)
        let sent = scripts.count

        let done = DispatchSemaphore(value: 0)
        DispatchQueue.global().async {
            view.authenticate("late-token")
            done.signal()
        }
        done.wait()

        // WebKit only accepts calls on the main thread, so the update waits for it.
        XCTAssertEqual(scripts.count, sent)
        drainMainQueue()
        XCTAssertEqual(scripts.count, sent + 1)
        XCTAssertEqual(options(in: scripts.last)?["token"] as? String, "late-token")
    }

    @MainActor
    func testAuthenticate_queuedFromABackgroundThread_doesNotUndoALaterCall() {
        var scripts: [String] = []
        let view = webView(token: "test-token", config: connectConfig) { scripts.append($0) }
        sendLoad(view)

        let done = DispatchSemaphore(value: 0)
        DispatchQueue.global().async {
            view.authenticate("old-token")
            done.signal()
        }
        done.wait()
        // A sign-out on the main thread runs before the queued background update.
        view.authenticate(nil)
        drainMainQueue()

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
    func testAuthenticate_withNilBeforeAnyToken_signsOutTheConnectorsOwnSession() {
        var scripts: [String] = []
        let view = webView(token: nil, config: connectConfig) { scripts.append($0) }
        sendLoad(view)
        XCTAssertNil(options(in: scripts.last)?["token"])

        // The user signed in through the Connector itself, then the app signed out.
        view.authenticate(nil)

        XCTAssertTrue(options(in: scripts.last)?["token"] is NSNull)
    }

    @MainActor
    func testAuthenticate_withNilBeforeConnect_signsOutOnLoad() throws {
        let connector = QuilttConnector()
        connector.authenticate(token: nil)
        let view = try XCTUnwrap(connector.connect(config: connectConfig) as? QuilttConnectorWebview)
        var scripts: [String] = []
        view.evaluateScript = { scripts.append($0) }

        sendLoad(view)

        XCTAssertTrue(options(in: scripts.last)?["token"] is NSNull)
    }

    @MainActor
    func testScript_repeatsAnExplicitSignOut() {
        var scripts: [String] = []
        let view = webView(token: "test-token", config: connectConfig) { scripts.append($0) }
        sendLoad(view)
        sendLoad(view)
        view.authenticate(nil)
        view.authenticate(nil)

        let page = FakePage(origin: "https://test-connector.quiltt.app")
        scripts.forEach { page.run($0) }

        // A repeated Load is dropped; a repeated sign-out is not, since the user may have
        // signed in through the Connector in between.
        XCTAssertEqual(page.posted.count, 3)
    }

    @MainActor
    func testCommit_holdsChangesUntilTheNewPageLoads() {
        var scripts: [String] = []
        let view = webView(token: "test-token", config: connectConfig) { scripts.append($0) }
        sendLoad(view)
        let sent = scripts.count

        // The new page may not be listening yet, so a message now could be missed.
        view.webView(view, didCommit: nil)
        view.authenticate("next-token")
        XCTAssertEqual(scripts.count, sent)

        sendLoad(view)
        XCTAssertEqual(options(in: scripts.last)?["token"] as? String, "next-token")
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

    @MainActor
    func testConnector_authenticateFromABackgroundThread_waitsForTheMainThread() throws {
        let connector = QuilttConnector()
        let view = try XCTUnwrap(connector.connect(config: connectConfig) as? QuilttConnectorWebview)
        var scripts: [String] = []
        view.evaluateScript = { scripts.append($0) }
        sendLoad(view)
        let sent = scripts.count

        let done = DispatchSemaphore(value: 0)
        DispatchQueue.global().async {
            connector.authenticate(token: "late-token")
            done.signal()
        }
        done.wait()

        XCTAssertEqual(scripts.count, sent)
        drainMainQueue()
        XCTAssertEqual(scripts.count, sent + 1)
        XCTAssertEqual(options(in: scripts.last)?["token"] as? String, "late-token")
    }
}
