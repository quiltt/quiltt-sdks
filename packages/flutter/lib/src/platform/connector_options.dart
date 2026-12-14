import 'dart:convert';

/// Hands the session and launch options to the Connector page in a WebView.
///
/// The Connector reads `token`, `connectionId` and `institution` only from an
/// `Options` message, never from the URL, and replaces all three on every
/// message. [runJavaScript] evaluates a script in the WebView's current page.
class ConnectorOptionsSender {
  /// Creates a sender that evaluates scripts with [runJavaScript].
  ConnectorOptionsSender(this.runJavaScript);

  /// Evaluates a script in the WebView's current page.
  final Future<void> Function(String script) runJavaScript;

  String? _connectorId;
  String? _token;
  String? _connectionId;
  String? _institution;
  bool _loaded = false;

  // Outlives pages: once handed a token, the Connector may resume that session
  // on its own, so a later page without a session still has to sign it out. An
  // explicit sign-out counts too: the session may be one the user started
  // inside the Connector.
  bool _handedToken = false;

  /// Prepares the options for a Connector page that is about to load.
  void start({
    required String connectorId,
    String? token,
    String? connectionId,
    String? institution,
  }) {
    _connectorId = connectorId;
    _token = token;
    _connectionId = connectionId;
    _institution = institution;
    _loaded = false;
  }

  /// Sends the options once the Connector page reports `Load`.
  Future<void> load() {
    _loaded = true;
    return _send();
  }

  /// Sets the session token, and updates the Connector if it has loaded.
  ///
  /// Passing null signs the Connector out.
  Future<void> authenticate(String? token) async {
    _token = token;
    if (token == null) _handedToken = true;
    // Delivered even if the page already has the same options: the session may
    // have changed inside the Connector since.
    if (_loaded) await _send(repeat: true);
  }

  /// Marks the Connector page as gone, so later changes wait for the next `Load`.
  ///
  /// Call it when the Connector closes and when a new page starts loading: that page
  /// may not be listening yet, and the script would record a message it missed as
  /// delivered.
  void unload() {
    _loaded = false;
  }

  Future<void> _send({bool repeat = false}) async {
    final connectorId = _connectorId;
    if (connectorId == null) return;
    final options = buildConnectorOptions(
      connectorId: connectorId,
      token: _token,
      handedToken: _handedToken,
      connectionId: _connectionId,
      institution: _institution,
    );
    if (_token != null) _handedToken = true;
    await runJavaScript(
      buildConnectorOptionsScript(connectorId, options, repeat: repeat),
    );
  }
}

/// Builds the `Options` message for the Connector.
///
/// A token that went away is sent as null, which signs the Connector out. With
/// no token to hand or take back, `token` is left out so the Connector's own
/// sign-in is untouched.
Map<String, Object?> buildConnectorOptions({
  required String connectorId,
  String? token,
  bool handedToken = false,
  String? connectionId,
  String? institution,
}) {
  return {
    'source': 'quiltt',
    'type': 'Options',
    if (token != null) 'token': token else if (handedToken) 'token': null,
    'connectorId': connectorId,
    'connectionId': ?connectionId,
    'institution': ?institution,
  };
}

/// Builds the script that posts [options] to the Connector page.
///
/// The script runs in whichever page is on screen, so it refuses to hand the
/// session to anything but the Connector origin. Each message remounts the
/// Connector, so unless [repeat] is set, a page only hears about options it does
/// not have yet. JSON keeps any quote in a value from breaking out of the script.
String buildConnectorOptionsScript(
  String connectorId,
  Map<String, Object?> options, {
  bool repeat = false,
}) {
  final origin = jsonEncode('https://$connectorId.quiltt.app');
  final json = jsonEncode(options);
  final skip = repeat ? 'false' : 'window.__quilttOptions === serialized';
  return '''
(function () {
  if (window.location.origin !== $origin) {
    return;
  }
  var options = $json;
  var serialized = JSON.stringify(options);
  if ($skip) {
    return;
  }
  window.__quilttOptions = serialized;
  window.postMessage(options);
})();''';
}
