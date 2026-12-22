package app.quiltt.connector

import android.content.Context
import android.net.Uri
import android.os.Looper
import android.webkit.WebView
import org.json.JSONArray
import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.RuntimeEnvironment
import org.robolectric.Shadows.shadowOf
import org.robolectric.annotation.Config
import org.mozilla.javascript.Context as JsContext
import org.mozilla.javascript.Scriptable

@RunWith(RobolectricTestRunner::class)
@Config(sdk = [33])
class QuilttConnectorWebViewTest {

    @Test
    fun load_includesThemeModeWhenProvided() {
        val context = RuntimeEnvironment.getApplication()
        val webView = QuilttConnectorWebView(context)

        val config = QuilttConnectorConnectConfiguration(
            connectorId = "test-connector",
            appLauncherUrl = "https://example.com/callback",
            themeMode = "dark",
        )

        webView.load(
            token = "test-token",
            config = config,
        )

        val loadedUrl = shadowOf(webView).lastLoadedUrl
        assertTrue(loadedUrl.contains("theme_mode=dark"))
    }

    @Test
    fun load_doesNotIncludeThemeModeWhenNotProvided() {
        val context = RuntimeEnvironment.getApplication()
        val webView = QuilttConnectorWebView(context)

        val config = QuilttConnectorConnectConfiguration(
            connectorId = "test-connector",
            appLauncherUrl = "https://example.com/callback",
        )

        webView.load(
            token = "test-token",
            config = config,
        )

        val loadedUrl = shadowOf(webView).lastLoadedUrl
        assertTrue(loadedUrl.contains("test-connector.quiltt.app"))
        assertTrue(!loadedUrl.contains("theme_mode"))
    }

    @Test
    fun load_includesAgentAndModeHeaders() {
        val context = RuntimeEnvironment.getApplication()
        val webView = QuilttConnectorWebView(context)

        val config = QuilttConnectorConnectConfiguration(
            connectorId = "test-connector",
            appLauncherUrl = "https://example.com/callback",
        )

        webView.load(
            token = "test-token",
            config = config,
        )

        val loadedUrl = shadowOf(webView).lastLoadedUrl
        assertTrue(loadedUrl.startsWith("https://test-connector.quiltt.app"))
        assertTrue(loadedUrl.contains("mode=webview"))
        assertTrue(loadedUrl.contains("agent=android-"))
    }

    // MARK: - OAuth URL Handling

    @Test
    fun fireOAuthFailure_invokesCallbacks() {
        val context = RuntimeEnvironment.getApplication()
        val config = QuilttConnectorConnectConfiguration(
            connectorId = "test-connector",
            appLauncherUrl = "https://example.com/callback",
        )

        var onEventCalled = false
        var onExitCalled = false
        var onExitErrorCalled = false

        val params = QuilttConnectorWebViewClientParams(
            context = context,
            webView = QuilttConnectorWebView(context),
            config = config,
            token = null,
            onEvent = { _, _ -> onEventCalled = true },
            onExit = { _, _ -> onExitCalled = true },
            onExitError = { onExitErrorCalled = true },
        )

        val client = QuilttConnectorWebViewClient(params)
        client.fireOAuthFailure()

        assertTrue("onEvent should be called on OAuth failure", onEventCalled)
        assertTrue("onExit should be called on OAuth failure", onExitCalled)
        assertTrue("onExitError should be called on OAuth failure", onExitErrorCalled)
    }

    @Test
    fun handleOAuthUrl_skipsNonHTTPS() {
        val context = RuntimeEnvironment.getApplication()
        val config = QuilttConnectorConnectConfiguration(
            connectorId = "test-connector",
            appLauncherUrl = "https://example.com/callback",
        )

        var onExitErrorCalled = false
        val params = QuilttConnectorWebViewClientParams(
            context = context,
            webView = QuilttConnectorWebView(context),
            config = config,
            token = null,
            onExitError = { onExitErrorCalled = true },
        )

        val client = QuilttConnectorWebViewClient(params)
        client.handleOAuthUrl(Uri.parse("http://example.com/oauth"))

        // Non-HTTPS URLs are silently skipped, no callbacks fired
        assertFalse("onExitError should NOT be called for non-HTTPS URL", onExitErrorCalled)
    }

    @Test
    fun handleOAuthUrl_withHTTPS_noBrowserFiresFailure() {
        val context = RuntimeEnvironment.getApplication()
        // Robolectric is permissive about unresolved intents by default; opt in to
        // strict checking so startActivity throws like it does on a real device
        // when no browser can handle the intent.
        shadowOf(context).checkActivities(true)

        val config = QuilttConnectorConnectConfiguration(
            connectorId = "test-connector",
            appLauncherUrl = "https://example.com/callback",
        )

        var onExitErrorCalled = false
        val params = QuilttConnectorWebViewClientParams(
            context = context,
            webView = QuilttConnectorWebView(context),
            config = config,
            token = null,
            onExitError = { onExitErrorCalled = true },
        )

        val client = QuilttConnectorWebViewClient(params)
        // HTTPS URL with no browser available (Robolectric default) should fire failure
        client.handleOAuthUrl(Uri.parse("https://secure.plaid.com/hl/test"))

        assertTrue("onExitError should be called when no browser is available", onExitErrorCalled)
    }

    // MARK: - Connector Options

    // Mirrors the Connector's token, authenticate, connect and reconnect specs.
    private fun loadedClient(
        config: QuilttConnectorConfiguration = QuilttConnectorConnectConfiguration(
            connectorId = "test-connector",
            appLauncherUrl = "https://example.com/callback",
        ),
        token: String? = "test-token",
    ): QuilttConnectorWebView {
        val webView = QuilttConnectorWebView(RuntimeEnvironment.getApplication())
        webView.load(token = token, config = config)
        sendLoad(webView)
        return webView
    }

    private fun sendLoad(webView: QuilttConnectorWebView) {
        shadowOf(webView).webViewClient.shouldOverrideUrlLoading(
            webView,
            testWebResourceRequest("quilttconnector://Load"),
        )
    }

    private fun lastScript(webView: WebView) = shadowOf(webView).lastEvaluatedJavascript

    @Test
    fun loadEvent_reconnect_sendsConnectionIdWithToken() {
        val webView = loadedClient(
            QuilttConnectorReconnectConfiguration(
                connectorId = "test-connector",
                appLauncherUrl = "https://example.com/callback",
                connectionId = "connection_reconnect",
            )
        )

        val script = lastScript(webView)
        assertTrue(script.contains("\"token\":\"test-token\""))
        assertTrue(script.contains("\"connectionId\":\"connection_reconnect\""))
        assertFalse(script.contains("\"institution\""))
    }

    @Test
    fun loadEvent_connect_sendsInstitutionWithToken() {
        val webView = loadedClient(
            QuilttConnectorConnectConfiguration(
                connectorId = "test-connector",
                appLauncherUrl = "https://example.com/callback",
                institution = "institution_test",
            )
        )

        val script = lastScript(webView)
        assertTrue(script.contains("\"token\":\"test-token\""))
        assertTrue(script.contains("\"institution\":\"institution_test\""))
        assertFalse(script.contains("\"connectionId\""))
    }

    @Test
    fun loadEvent_keepsQuotesInValuesFromBreakingTheScript() {
        val webView = loadedClient(
            QuilttConnectorConnectConfiguration(
                connectorId = "test-connector",
                appLauncherUrl = "https://example.com/callback",
                institution = "O'Brien \"Federal\"",
            )
        )

        assertTrue(lastScript(webView).contains("\"institution\":\"O'Brien \\\"Federal\\\"\""))
    }

    @Test
    fun authenticate_beforeLoad_sendsNothingUntilTheConnectorLoads() {
        val webView = QuilttConnectorWebView(RuntimeEnvironment.getApplication())
        webView.load(
            token = null,
            config = QuilttConnectorConnectConfiguration(
                connectorId = "test-connector",
                appLauncherUrl = "https://example.com/callback",
            ),
        )

        webView.authenticate("late-token")
        assertNull(shadowOf(webView).lastEvaluatedJavascript)

        sendLoad(webView)
        assertTrue(lastScript(webView).contains("\"token\":\"late-token\""))
    }

    @Test
    fun authenticate_afterLoad_sendsTheNewToken() {
        val webView = loadedClient(token = null)

        webView.authenticate("late-token")

        assertTrue(lastScript(webView).contains("\"token\":\"late-token\""))
    }

    @Test
    fun authenticate_withNullAfterAToken_signsTheConnectorOut() {
        val webView = loadedClient(
            QuilttConnectorReconnectConfiguration(
                connectorId = "test-connector",
                appLauncherUrl = "https://example.com/callback",
                connectionId = "connection_reconnect",
            )
        )

        webView.authenticate(null)

        val script = lastScript(webView)
        assertTrue(script.contains("\"token\":null"))
        assertTrue(script.contains("\"connectionId\":\"connection_reconnect\""))
    }

    @Test
    fun signOut_survivesANewDocument() {
        val webView = loadedClient()

        // The next document may resume the session the last one was handed.
        webView.load(
            token = null,
            config = QuilttConnectorConnectConfiguration(
                connectorId = "test-connector",
                appLauncherUrl = "https://example.com/callback",
            ),
        )
        sendLoad(webView)

        assertTrue(lastScript(webView).contains("\"token\":null"))
    }

    @Test
    fun authenticate_fromABackgroundThread_deliversOnTheUiThread() {
        val webView = loadedClient(token = null)
        val sent = lastScript(webView)

        val worker = Thread { webView.authenticate("late-token") }
        worker.start()
        worker.join()

        // WebView only accepts calls on its UI thread.
        assertEquals(sent, lastScript(webView))
        shadowOf(Looper.getMainLooper()).idle()
        assertTrue(lastScript(webView).contains("\"token\":\"late-token\""))
    }

    @Test
    fun authenticate_queuedFromABackgroundThread_doesNotUndoALaterCall() {
        val webView = loadedClient()

        val worker = Thread { webView.authenticate("old-token") }
        worker.start()
        worker.join()
        // A sign-out on the UI thread runs before the queued background update.
        webView.authenticate(null)
        shadowOf(Looper.getMainLooper()).idle()

        assertTrue(lastScript(webView).contains("\"token\":null"))
    }

    @Test
    fun pageStarted_holdsChangesUntilTheNewDocumentLoads() {
        val webView = loadedClient()
        val sent = lastScript(webView)

        // The new document may not be listening yet, so a message now could be missed.
        shadowOf(webView).webViewClient.onPageStarted(
            webView,
            "https://test-connector.quiltt.app/",
            null,
        )
        webView.authenticate("next-token")
        assertEquals(sent, lastScript(webView))

        sendLoad(webView)
        assertTrue(lastScript(webView).contains("\"token\":\"next-token\""))
    }

    // MARK: - Options Script

    // Runs the generated scripts in fake pages, so the origin and repeat checks are
    // exercised rather than only matched as text.
    private class FakePage(private val cx: JsContext, origin: String) {
        private val scope: Scriptable = cx.initStandardObjects()

        init {
            cx.evaluateString(
                scope,
                "var posted = []; var window = { location: { origin: ${JSONObject.quote(origin)} }, " +
                    "postMessage: function (message) { posted.push(JSON.stringify(message)); } };",
                "page",
                1,
                null,
            )
        }

        fun run(script: String) {
            cx.evaluateString(scope, script, "options", 1, null)
        }

        val posted: List<JSONObject>
            get() {
                val json = JsContext.toString(
                    cx.evaluateString(scope, "JSON.stringify(posted)", "posted", 1, null)
                )
                val array = JSONArray(json)
                return (0 until array.length()).map { JSONObject(array.getString(it)) }
            }
    }

    private fun <T> withPages(block: (newPage: (String) -> FakePage) -> T): T {
        val cx = JsContext.enter()
        try {
            cx.languageVersion = JsContext.VERSION_ES6
            return block { origin -> FakePage(cx, origin) }
        } finally {
            JsContext.exit()
        }
    }

    private val connectorOrigin = "https://test-connector.quiltt.app"

    @Test
    fun optionsScript_postsOnlyToTheConnectorOrigin() = withPages { newPage ->
        val script = lastScript(loadedClient())

        val connector = newPage(connectorOrigin).apply { run(script) }
        val foreign = newPage("https://bank.example").apply { run(script) }

        assertEquals(listOf("test-token"), connector.posted.map { it.getString("token") })
        assertTrue(foreign.posted.isEmpty())
    }

    @Test
    fun optionsScript_postsTheSameOptionsOncePerPage() = withPages { newPage ->
        val script = lastScript(loadedClient())
        val page = newPage(connectorOrigin)

        page.run(script)
        page.run(script)

        assertEquals(1, page.posted.size)
    }

    @Test
    fun optionsScript_postsChangedTokensAndSignOut() = withPages { newPage ->
        val webView = loadedClient()
        val first = lastScript(webView)
        webView.authenticate("next-token")
        val second = lastScript(webView)
        webView.authenticate(null)
        val signOut = lastScript(webView)

        val page = newPage(connectorOrigin)
        listOf(first, second, signOut).forEach(page::run)

        val posted = page.posted
        assertEquals(3, posted.size)
        assertEquals("test-token", posted[0].getString("token"))
        assertEquals("next-token", posted[1].getString("token"))
        assertTrue(posted[2].has("token") && posted[2].isNull("token"))
    }

    @Test
    fun authenticate_withNullBeforeAnyToken_signsOutTheConnectorsOwnSession() {
        val webView = loadedClient(token = null)
        assertFalse(lastScript(webView).contains("\"token\""))

        // The user signed in through the Connector itself, then the app signed out.
        webView.authenticate(null)

        assertTrue(lastScript(webView).contains("\"token\":null"))
    }

    @Test
    fun authenticate_withNullBeforeConnect_signsOutOnLoad() {
        val webView = QuilttConnectorWebView(RuntimeEnvironment.getApplication())
        webView.authenticate(null)

        webView.load(
            token = null,
            config = QuilttConnectorConnectConfiguration(
                connectorId = "test-connector",
                appLauncherUrl = "https://example.com/callback",
            ),
        )
        sendLoad(webView)

        assertTrue(lastScript(webView).contains("\"token\":null"))
    }

    @Test
    fun optionsScript_repeatsAnExplicitSignOut() = withPages { newPage ->
        val webView = loadedClient()
        webView.authenticate(null)
        val first = lastScript(webView)
        webView.authenticate(null)
        val second = lastScript(webView)

        val page = newPage(connectorOrigin)
        page.run(first)
        page.run(second)

        // The user may have signed in through the Connector in between.
        assertEquals(2, page.posted.size)
    }

    @Test
    fun optionsScript_aFreshPageGetsTheOptionsAgain() = withPages { newPage ->
        val script = lastScript(loadedClient())

        val before = newPage(connectorOrigin).apply { run(script) }
        val after = newPage(connectorOrigin).apply { run(script) }

        assertEquals(1, before.posted.size)
        assertEquals(1, after.posted.size)
    }

    @Test
    fun load_putsNeitherTokenNorReconnectIdInTheUrl() {
        val webView = QuilttConnectorWebView(RuntimeEnvironment.getApplication())

        webView.load(
            token = "test-token",
            config = QuilttConnectorReconnectConfiguration(
                connectorId = "test-connector",
                appLauncherUrl = "https://example.com/callback",
                connectionId = "connection_reconnect",
            ),
        )

        val loaded = Uri.parse(shadowOf(webView).lastLoadedUrl)
        assertEquals("https://example.com/callback", loaded.getQueryParameter("app_launcher_url"))
        assertFalse(loaded.toString().contains("test-token"))
        assertFalse(loaded.toString().contains("connection_reconnect"))
    }

    // MARK: - Navigation Interception

    private fun newClient(
        context: Context,
        webView: WebView = QuilttConnectorWebView(context),
        token: String? = "test-token",
        onEvent: ConnectorSDKOnEventCallback? = null,
        onExit: ConnectorSDKOnEventExitCallback? = null,
        onExitSuccess: ConnectorSDKOnExitSuccessCallback? = null,
        onExitAbort: ConnectorSDKOnExitAbortCallback? = null,
        onExitError: ConnectorSDKOnExitErrorCallback? = null,
    ): QuilttConnectorWebViewClient = QuilttConnectorWebViewClient(
        QuilttConnectorWebViewClientParams(
            context = context,
            webView = webView,
            config = QuilttConnectorConnectConfiguration(
                connectorId = "test-connector",
                appLauncherUrl = "https://example.com/callback",
            ),
            token = token,
            onEvent = onEvent,
            onExit = onExit,
            onExitSuccess = onExitSuccess,
            onExitAbort = onExitAbort,
            onExitError = onExitError,
        )
    )

    @Test
    fun shouldOverrideUrlLoading_loadEvent_injectsOptionsAndNotifies() {
        val context = RuntimeEnvironment.getApplication()
        val webView = QuilttConnectorWebView(context)
        var event: ConnectorSDKEventType? = null
        val client = newClient(context, webView, onEvent = { type, _ -> event = type })

        val intercepted = client.shouldOverrideUrlLoading(
            webView,
            testWebResourceRequest("quilttconnector://Load"),
        )

        assertTrue("Quiltt events must be intercepted", intercepted)
        assertEquals(ConnectorSDKEventType.Load, event)

        val script = shadowOf(webView).lastEvaluatedJavascript
        assertTrue(script.contains("window.postMessage(options)"))
        assertTrue(script.contains("\"type\":\"Options\""))
        assertTrue(script.contains("\"token\":\"test-token\""))
        assertTrue(script.contains("\"connectorId\":\"test-connector\""))
    }

    private fun exitErrorMetadata(url: String): ConnectorSDKCallbackMetadata? {
        val context = RuntimeEnvironment.getApplication()
        val webView = QuilttConnectorWebView(context)
        var metadata: ConnectorSDKCallbackMetadata? = null
        val client = newClient(context, webView, onExitError = { metadata = it })

        client.shouldOverrideUrlLoading(webView, testWebResourceRequest(url))
        return metadata
    }

    @Test
    fun shouldOverrideUrlLoading_exitError_withoutCodeHasNoError() {
        assertNull(exitErrorMetadata("quilttconnector://ExitError")?.error)
    }

    @Test
    fun shouldOverrideUrlLoading_exitError_parsesErrorCode() {
        val error = exitErrorMetadata("quilttconnector://ExitError?errorCode=feature_not_enabled")?.error

        assertEquals("feature_not_enabled", error?.code)
        assertEquals("The requested institution requires a feature that is not enabled.", error?.message)
    }

    @Test
    fun shouldOverrideUrlLoading_exitError_mapsInstitutionUnresolvableMessage() {
        val error = exitErrorMetadata("quilttconnector://ExitError?errorCode=institution_unresolvable")?.error

        assertEquals("institution_unresolvable", error?.code)
        assertEquals("The requested institution could not be found.", error?.message)
    }

    @Test
    fun shouldOverrideUrlLoading_exitError_preservesUnknownErrorCode() {
        val error = exitErrorMetadata("quilttconnector://ExitError?errorCode=future_code")?.error

        assertEquals("future_code", error?.code)
    }

    @Test
    fun shouldOverrideUrlLoading_exitError_mapsStartupReasonMessages() {
        val cases = mapOf(
            "preflight_failed" to "The Connector could not be reached.",
            "asset_load_failed" to "A required Connector asset could not be loaded.",
            "webview_failed" to "The Connector could not be displayed.",
            "startup_timeout" to "The Connector did not finish loading.",
        )

        for ((reason, expectedMessage) in cases) {
            val error = exitErrorMetadata("quilttconnector://ExitError?reason=$reason")?.error

            assertEquals(reason, error?.code)
            assertEquals(expectedMessage, error?.message)
        }
    }

    @Test
    fun shouldOverrideUrlLoading_exitError_reasonWinsOverErrorCode() {
        val error = exitErrorMetadata(
            "quilttconnector://ExitError?reason=startup_timeout&errorCode=feature_not_enabled"
        )?.error

        assertEquals("startup_timeout", error?.code)
        assertEquals("The Connector did not finish loading.", error?.message)
    }

    @Test
    fun shouldOverrideUrlLoading_loadEvent_withoutTokenLeavesTheConnectorToSignIn() {
        val context = RuntimeEnvironment.getApplication()
        val webView = QuilttConnectorWebView(context)
        val client = newClient(context, webView, token = null)

        client.shouldOverrideUrlLoading(webView, testWebResourceRequest("quilttconnector://Load"))

        // Absent, not null: null would sign out a session the Connector resumed itself.
        assertFalse(shadowOf(webView).lastEvaluatedJavascript.contains("\"token\""))
    }

    @Test
    fun shouldOverrideUrlLoading_exitSuccess_clearsStorageAndFiresCallbacks() {
        val context = RuntimeEnvironment.getApplication()
        val webView = QuilttConnectorWebView(context)
        val fired = mutableListOf<String>()
        var metadata: ConnectorSDKCallbackMetadata? = null
        val client = newClient(
            context,
            webView,
            onEvent = { _, _ -> fired.add("onEvent") },
            onExit = { _, _ -> fired.add("onExit") },
            onExitSuccess = { fired.add("onExitSuccess"); metadata = it },
        )

        val intercepted = client.shouldOverrideUrlLoading(
            webView,
            testWebResourceRequest(
                "quilttconnector://ExitSuccess?profileId=profile-1&connectionId=conn-1"
            ),
        )

        assertTrue(intercepted)
        assertEquals(listOf("onEvent", "onExit", "onExitSuccess"), fired)
        assertEquals("localStorage.clear();", shadowOf(webView).lastEvaluatedJavascript)
        assertEquals("test-connector", metadata?.connectorId)
        assertEquals("profile-1", metadata?.profileId)
        assertEquals("conn-1", metadata?.connectionId)
    }

    @Test
    fun shouldOverrideUrlLoading_exitAbort_firesAbortCallback() {
        val context = RuntimeEnvironment.getApplication()
        val webView = QuilttConnectorWebView(context)
        var abortMetadata: ConnectorSDKCallbackMetadata? = null
        val client = newClient(context, webView, onExitAbort = { abortMetadata = it })

        val intercepted = client.shouldOverrideUrlLoading(
            webView,
            testWebResourceRequest("quilttconnector://ExitAbort"),
        )

        assertTrue(intercepted)
        assertEquals("test-connector", abortMetadata?.connectorId)
        assertEquals("localStorage.clear();", shadowOf(webView).lastEvaluatedJavascript)
    }

    @Test
    fun shouldOverrideUrlLoading_exitError_firesErrorCallback() {
        val context = RuntimeEnvironment.getApplication()
        val webView = QuilttConnectorWebView(context)
        var errorMetadata: ConnectorSDKCallbackMetadata? = null
        val client = newClient(context, webView, onExitError = { errorMetadata = it })

        val intercepted = client.shouldOverrideUrlLoading(
            webView,
            testWebResourceRequest("quilttconnector://ExitError"),
        )

        assertTrue(intercepted)
        assertEquals("test-connector", errorMetadata?.connectorId)
    }

    @Test
    fun shouldOverrideUrlLoading_navigateEvent_opensDecodedUrlInBrowser() {
        val context = RuntimeEnvironment.getApplication()
        val webView = QuilttConnectorWebView(context)
        val client = newClient(context, webView)

        val intercepted = client.shouldOverrideUrlLoading(
            webView,
            testWebResourceRequest(
                "quilttconnector://Navigate" +
                    "?url=https%253A%252F%252Fsecure.plaid.com%252Fhl%252Ftest"
            ),
        )

        assertTrue(intercepted)
        val started = shadowOf(context).nextStartedActivity
        assertEquals("https://secure.plaid.com/hl/test", started?.dataString)
    }

    @Test
    fun shouldOverrideUrlLoading_navigateEvent_missingUrl_doesNotOpenBrowser() {
        val context = RuntimeEnvironment.getApplication()
        val webView = QuilttConnectorWebView(context)
        val client = newClient(context, webView)

        client.shouldOverrideUrlLoading(
            webView,
            testWebResourceRequest("quilttconnector://Navigate"),
        )

        assertNull("Nothing should be opened without a url parameter", shadowOf(context).nextStartedActivity)
    }

    @Test
    fun shouldOverrideUrlLoading_navigateEvent_unresolvableUrl_doesNotOpenBrowser() {
        val context = RuntimeEnvironment.getApplication()
        val webView = QuilttConnectorWebView(context)
        val client = newClient(context, webView)

        client.shouldOverrideUrlLoading(
            webView,
            testWebResourceRequest("quilttconnector://Navigate?url=not-a-url"),
        )

        assertNull(shadowOf(context).nextStartedActivity)
    }

    // MARK: - URL Encoding

    @Test
    fun shouldOverrideUrlLoading_navigateEvent_opensEveryEncodingOfATargetUnchanged() {
        val wrappers = mapOf<String, (String) -> String>(
            "encoded once" to { target -> Uri.encode(target) },
            "encoded by the MX handler and the Connector" to { target ->
                UrlFixtures.connectorSmartEncode(Uri.encode(target))
            },
            "encoded three times" to { target -> UrlFixtures.encodeTimes(target, 3) },
        )

        wrappers.forEach { (wrapper, wrap) ->
            UrlFixtures.httpsUrls.forEach { (shape, target) ->
                val context = RuntimeEnvironment.getApplication()
                val webView = QuilttConnectorWebView(context)
                val client = newClient(context, webView)

                // The Connector appends `source` and `channelId` after `url`.
                client.shouldOverrideUrlLoading(
                    webView,
                    testWebResourceRequest(
                        "quilttconnector://Navigate?url=${wrap(target)}&source=quiltt&channelId=channel_test"
                    ),
                )

                val started = shadowOf(context).nextStartedActivity
                assertEquals("$wrapper, $shape", target, started?.dataString)
            }
        }
    }

    @Test
    fun shouldOverrideUrlLoading_navigateEvent_keepsNestedRedirectParametersInsideRedirectUri() {
        val context = RuntimeEnvironment.getApplication()
        val webView = QuilttConnectorWebView(context)
        val client = newClient(context, webView)
        val target = UrlFixtures.completeUrls.getValue("a nested redirect_uri with its own query")

        client.shouldOverrideUrlLoading(
            webView,
            testWebResourceRequest("quilttconnector://Navigate?url=${Uri.encode(target)}"),
        )

        val opened = Uri.parse(shadowOf(context).nextStartedActivity?.dataString)
        assertNull(opened.getQueryParameter("step"))
        assertNull(opened.getQueryParameter("member"))
        assertEquals(
            "https://aggregator.example.com/oauth/callback?step=consent&member=MBR-1",
            opened.getQueryParameter("redirect_uri"),
        )
        assertEquals("a+b==", opened.getQueryParameter("state"))
    }

    @Test
    fun load_passesEveryEncodingOfAnAppLauncherUrlToTheConnectorUnchanged() {
        for (layers in 0..2) {
            UrlFixtures.completeUrls.forEach { (shape, launcher) ->
                val webView = QuilttConnectorWebView(RuntimeEnvironment.getApplication())

                webView.load(
                    token = "test-token",
                    config = QuilttConnectorConnectConfiguration(
                        connectorId = "test-connector",
                        appLauncherUrl = UrlFixtures.encodeTimes(launcher, layers),
                    ),
                )

                val loaded = Uri.parse(shadowOf(webView).lastLoadedUrl)
                assertEquals("$layers layer(s), $shape", launcher, loaded.getQueryParameter("app_launcher_url"))
                assertNull(loaded.getQueryParameter("step"))
            }
        }
    }

    @Test
    fun load_passesAMalformedAppLauncherUrlToTheConnectorAsGiven() {
        val webView = QuilttConnectorWebView(RuntimeEnvironment.getApplication())

        webView.load(
            token = "test-token",
            config = QuilttConnectorConnectConfiguration(
                connectorId = "test-connector",
                appLauncherUrl = "%E0%A4%A",
            ),
        )

        val loaded = Uri.parse(shadowOf(webView).lastLoadedUrl)
        assertEquals("%E0%A4%A", loaded.getQueryParameter("app_launcher_url"))
    }

    @Test
    fun shouldOverrideUrlLoading_unknownQuilttEvent_isInterceptedAndIgnored() {
        val context = RuntimeEnvironment.getApplication()
        val webView = QuilttConnectorWebView(context)
        var called = false
        val client = newClient(
            context,
            webView,
            onEvent = { _, _ -> called = true },
            onExit = { _, _ -> called = true },
        )

        val intercepted = client.shouldOverrideUrlLoading(
            webView,
            testWebResourceRequest("quilttconnector://SomethingElse"),
        )

        assertTrue(intercepted)
        assertFalse("Unknown events must not fire callbacks", called)
    }

    @Test
    fun shouldOverrideUrlLoading_authenticateEvent_firesNoCallbacks() {
        val context = RuntimeEnvironment.getApplication()
        val webView = QuilttConnectorWebView(context)
        var called = false
        val client = newClient(
            context,
            webView,
            onEvent = { _, _ -> called = true },
            onExit = { _, _ -> called = true },
        )

        val intercepted = client.shouldOverrideUrlLoading(
            webView,
            testWebResourceRequest("quilttconnector://Authenticate?profileId=profile-1"),
        )

        assertTrue(intercepted)
        assertFalse("Authenticate is a no-op on mobile", called)
    }

    @Test
    fun shouldOverrideUrlLoading_regularHttpsUrl_isRenderedInTheWebView() {
        val context = RuntimeEnvironment.getApplication()
        val webView = QuilttConnectorWebView(context)
        val client = newClient(context, webView)

        val intercepted = client.shouldOverrideUrlLoading(
            webView,
            testWebResourceRequest("https://test-connector.quiltt.app/index.html"),
        )

        assertFalse("Regular navigations must stay in the WebView", intercepted)
    }
}
