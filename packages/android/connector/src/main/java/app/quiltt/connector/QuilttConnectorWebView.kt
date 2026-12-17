package app.quiltt.connector

import android.content.Context
import android.content.Intent
import android.graphics.Bitmap
import android.net.Uri
import android.os.Handler
import android.os.Looper
import android.util.Log
import android.view.View
import android.view.ViewGroup.LayoutParams.MATCH_PARENT
import android.webkit.URLUtil
import android.webkit.WebResourceRequest
import android.webkit.WebView
import android.webkit.WebViewClient
import java.util.concurrent.atomic.AtomicInteger
import org.json.JSONObject

class QuilttConnectorWebView(context: Context) : WebView(context) {
    private var client: QuilttConnectorWebViewClient? = null
    private val mainHandler = Handler(Looper.getMainLooper())

    // Bumped on every call, so an update queued from a background thread is dropped once
    // a newer one has been made: the latest call always wins.
    private val authenticateCalls = AtomicInteger()

    // An explicit sign-out before any Connector page exists still applies to the first one.
    private var signOutRequested = false

    init {
        visibility = View.VISIBLE
        layoutParams = LayoutParams(MATCH_PARENT, MATCH_PARENT)
        this.settings.javaScriptEnabled = true
        this.settings.domStorageEnabled = true
    }

    fun load(
        token: String?,
        config: QuilttConnectorConfiguration,
        onEvent: ConnectorSDKOnEventCallback? = null,
        onExit: ConnectorSDKOnEventExitCallback? = null,
        onExitSuccess: ConnectorSDKOnExitSuccessCallback? = null,
        onExitAbort: ConnectorSDKOnExitAbortCallback? = null,
        onExitError: ConnectorSDKOnExitErrorCallback? = null
    ) {
        val clientParams = QuilttConnectorWebViewClientParams(
            context = context,
            webView = this,
            config = config,
            token = token,
            onEvent = onEvent,
            onExit = onExit,
            onExitSuccess = onExitSuccess,
            onExitAbort = onExitAbort,
            onExitError = onExitError,
            handedToken = (client?.hasHandedToken ?: false) || signOutRequested,
        )
        val client = QuilttConnectorWebViewClient(clientParams)
        this.client = client
        this.webViewClient = client
        
        // Apply smart URL encoding to the app launcher URL
        val safeAppLauncherUrl = UrlUtils.smartEncodeURIComponent(config.appLauncherUrl)
        
        // Build the URL using Uri.Builder to properly handle parameter encoding
        val urlBuilder = Uri.Builder()
            .scheme("https")
            .authority("${config.connectorId}.quiltt.app")
            .appendQueryParameter("mode", "webview")
            .appendQueryParameter("agent", "android-${quilttSdkVersion}")
        
        // Handle the app launcher URL with special care
        if (UrlUtils.isEncoded(safeAppLauncherUrl)) {
            // If already encoded, decode once to prevent double encoding
            val decodedOnce = Uri.decode(safeAppLauncherUrl)
            urlBuilder.appendQueryParameter("app_launcher_url", decodedOnce)
        } else {
            urlBuilder.appendQueryParameter("app_launcher_url", safeAppLauncherUrl)
        }

        // Add theme mode if provided
        config.themeMode?.let { themeMode ->
            urlBuilder.appendQueryParameter("theme_mode", themeMode)
        }
        
        val url = urlBuilder.build().toString()
        val sdkAgent = TelemetryUtils.getSDKAgent(
            quilttSdkVersion,
            TelemetryUtils.getRuntimePlatformInfo()
        )
        val headers = mapOf("Quiltt-SDK-Agent" to sdkAgent)
        this.loadUrl(url, headers)
    }

    /**
     * Hands a new session token, or null to sign out, to the loaded Connector. Safe to call
     * from any thread.
     */
    fun authenticate(token: String?) {
        // WebView only accepts calls on its UI thread, and apps may refresh a token from a
        // background callback.
        val call = authenticateCalls.incrementAndGet()
        val apply = {
            if (token == null) signOutRequested = true
            client?.authenticate(token)
        }
        if (Looper.myLooper() == Looper.getMainLooper()) {
            apply()
        } else {
            mainHandler.post {
                if (authenticateCalls.get() == call) apply()
            }
        }
    }
}

data class QuilttConnectorWebViewClientParams(
    val context: Context,
    val webView: WebView,
    val config: QuilttConnectorConfiguration,
    val token: String?,
    val onEvent: ConnectorSDKOnEventCallback? = null,
    val onExit: ConnectorSDKOnEventExitCallback? = null,
    val onExitSuccess: ConnectorSDKOnExitSuccessCallback? = null,
    val onExitAbort: ConnectorSDKOnExitAbortCallback? = null,
    val onExitError: ConnectorSDKOnExitErrorCallback? = null,
    /** Whether the Connector may hold a session it must be told to sign out of. */
    val handedToken: Boolean = false,
)

class QuilttConnectorWebViewClient(private val params: QuilttConnectorWebViewClientParams) : WebViewClient() {
    
    companion object {
        private const val TAG = "QuilttConnectorWebView"
    }

    private var token: String? = params.token
    private var loaded = false

    // Outlives documents: once handed a token, the Connector may resume that session on
    // its own, so a later document without a session still has to sign it out. An explicit
    // sign-out counts too: the session may be one the user started inside the Connector.
    private var handedToken = params.handedToken
    internal val hasHandedToken: Boolean get() = handedToken

    fun authenticate(token: String?) {
        this.token = token
        if (token == null) handedToken = true
        // An explicit call is delivered even if the page already has the same options:
        // the session may have changed inside the Connector since.
        if (loaded) initInjectJavaScript(repeat = true)
    }

    override fun onPageStarted(view: WebView, url: String?, favicon: Bitmap?) {
        super.onPageStarted(view, url, favicon)
        // The new document may not be listening yet, and the options script would record
        // a message it missed as delivered, so changes wait for that document's Load.
        loaded = false
    }
    
    override fun shouldOverrideUrlLoading(view: WebView, request: WebResourceRequest): Boolean {
        val url = request.url
        Log.d(TAG, "Intercepted URL: $url")
        if (isQuilttEvent(url)) {
            handleQuilttEvent(url)
            return true
        }
        if (shouldRender(url)) {
            return false
        }
        handleOAuthUrl(url)
        return true
    }

    private fun exitError(uri: Uri): ConnectorSDKCallbackError? {
        // A startup `reason` wins over `errorCode`.
        val code = listOf("reason", "errorCode")
            .firstNotNullOfOrNull { uri.getQueryParameter(it)?.takeIf { value -> value.isNotEmpty() } }
            ?: return null
        val message = when (code) {
            "feature_not_enabled" -> "The requested institution requires a feature that is not enabled."
            "institution_unresolvable" -> "The requested institution could not be found."
            "preflight_failed" -> "The Connector could not be reached."
            "asset_load_failed" -> "A required Connector asset could not be loaded."
            "webview_failed" -> "The Connector could not be displayed."
            "startup_timeout" -> "The Connector did not finish loading."
            else -> "The Connector could not open the requested institution."
        }
        return ConnectorSDKCallbackError(code, message)
    }

    private fun handleQuilttEvent(url: Uri) {
        val urlComponents = Uri.parse(url.toString())
        val connectorId = params.config.connectorId
        val profileId = urlComponents.getQueryParameter("profileId")
        val connectionId = urlComponents.getQueryParameter("connectionId")
        val metadata = ConnectorSDKCallbackMetadata(
            connectorId = connectorId,
            profileId = profileId,
            connectionId = connectionId,
            error = if (url.host == "ExitError") exitError(urlComponents) else null,
        )
        Log.d(TAG, "handleQuilttEvent: $url")
        when (url.host) {
            "Load" -> {
                loaded = true
                initInjectJavaScript()
                params.onEvent?.invoke(ConnectorSDKEventType.Load, metadata)
            }
            "ExitAbort" -> {
                clearLocalStorage()
                params.onEvent?.invoke(ConnectorSDKEventType.ExitAbort, metadata)
                params.onExit?.invoke(ConnectorSDKEventType.ExitAbort, metadata)
                params.onExitAbort?.invoke(metadata)
            }
            "ExitError" -> {
                clearLocalStorage()
                params.onEvent?.invoke(ConnectorSDKEventType.ExitError, metadata)
                params.onExit?.invoke(ConnectorSDKEventType.ExitError, metadata)
                params.onExitError?.invoke(metadata)
            }
            "ExitSuccess" -> {
                clearLocalStorage()
                params.onEvent?.invoke(ConnectorSDKEventType.ExitSuccess, metadata)
                params.onExit?.invoke(ConnectorSDKEventType.ExitSuccess, metadata)
                params.onExitSuccess?.invoke(metadata)
            }
            "Authenticate" -> {
                Log.d(TAG, "Authenticate: $profileId")
            }
            "Navigate" -> {
                val navigateUrlString = urlComponents.getQueryParameter("url")
                if (navigateUrlString != null) {
                    handleNavigateUrl(navigateUrlString)
                } else {
                    Log.w(TAG, "Navigate URL missing from request")
                }
            }
            else -> {
                Log.w(TAG, "Unhandled event: $url")
            }
        }
    }
    
    private fun handleNavigateUrl(navigateUrlString: String) {
        val resolved = UrlUtils.resolveUrl(navigateUrlString)
        if (resolved != null) {
            handleOAuthUrl(Uri.parse(resolved))
        } else {
            Log.e(TAG, "Failed to parse OAuth URL after decoding attempts: $navigateUrlString")
        }
    }
    
    private fun initInjectJavaScript(repeat: Boolean = false) {
        val connectorId = params.config.connectorId
        val currentToken = token
        if (currentToken != null) handedToken = true

        // The Connector replaces token, connectionId and institution on every Options
        // message. A token that goes away is sent as null, which signs the Connector out;
        // an absent one leaves the Connector's own sign-in alone. JSON keeps any quote in
        // a value from breaking out of the script.
        val options = JSONObject()
            .put("source", "quiltt")
            .put("type", "Options")
            .put("connectorId", connectorId)
        when {
            currentToken != null -> options.put("token", currentToken)
            handedToken -> options.put("token", JSONObject.NULL)
        }
        params.config.connectionId?.let { options.put("connectionId", it) }
        params.config.institution?.let { options.put("institution", it) }

        // The script runs in whichever document is on screen, so it refuses to hand the
        // session to anything but the Connector origin. Each message remounts the
        // Connector, so a repeated Load only hears about options it does not have yet.
        val origin = JSONObject.quote("https://$connectorId.quiltt.app")
        val skipRepeat = if (repeat) "false" else "window.__quilttOptions === serialized"
        val script = """
            (function () {
              if (window.location.origin !== $origin) {
                return;
              }
              var options = $options;
              var serialized = JSON.stringify(options);
              if ($skipRepeat) {
                return;
              }
              window.__quilttOptions = serialized;
              window.postMessage(options);
            })();
        """.trimIndent()

        params.webView.evaluateJavascript(script, null)
    }

    private fun clearLocalStorage() {
        val script = "localStorage.clear();"
        params.webView.evaluateJavascript(script, null)
    }

    private fun shouldRender(url: Uri): Boolean {
        if (isQuilttEvent(url)) {
            return false
        }
        return true
    }

    fun handleOAuthUrl(oauthUrl: Uri) {
        // Check if URL uses HTTPS scheme using the Uri's scheme property
        if (oauthUrl.scheme?.lowercase() != "https") {
            Log.w(TAG, "Skipping non-HTTPS URL: $oauthUrl")
            return
        }
        
        // Open the URL in the system browser. We intentionally skip
        // `Intent.resolveActivity()` as a preflight — on Android 11+ it is
        // subject to package-visibility filtering and can return null even when
        // a browser is installed. `startActivity` throws
        // `ActivityNotFoundException` if nothing can handle the intent.
        try {
            val intent = Intent(Intent.ACTION_VIEW, oauthUrl)
            intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            params.context.startActivity(intent)
        } catch (error: Exception) {
            Log.e(TAG, "Failed to open URL in browser: $oauthUrl", error)
            fireOAuthFailure()
        }
    }

    fun fireOAuthFailure() {
        val metadata = ConnectorSDKCallbackMetadata(
            connectorId = params.config.connectorId,
            profileId = null,
            connectionId = null,
        )
        params.onEvent?.invoke(ConnectorSDKEventType.ExitError, metadata)
        params.onExit?.invoke(ConnectorSDKEventType.ExitError, metadata)
        params.onExitError?.invoke(metadata)
    }

    private fun isQuilttEvent(url: Uri): Boolean {
        return url.toString().startsWith("quilttconnector://")
    }
}