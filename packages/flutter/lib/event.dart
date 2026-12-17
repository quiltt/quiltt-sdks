/// Canonical event type values matching the Quiltt Connector JS SDK.
///
/// Values are identical to the `ConnectorSDKEventType` enum in `@quiltt/core`
/// and are consistent across mobile and web platforms.
///
/// The mobile WebView receives PascalCase URL-scheme hosts from the connector
/// web app (e.g. `quilttconnector://ExitSuccess`). [fromUrlHost] maps these to
/// the correct enum case — the same pattern used by the iOS and Android SDKs.
enum ConnectorSDKEventType {
  opened('opened'),
  loaded('loaded'),
  exitSuccessful('exited.successful'),
  exitAborted('exited.aborted'),
  exitErrored('exited.errored');

  const ConnectorSDKEventType(this.value);

  /// The canonical string value used by the Quiltt JS SDK.
  final String value;

  /// Maps a URL-scheme host (as received from the WebView on mobile) to the
  /// corresponding [ConnectorSDKEventType].
  ///
  /// Android's URI parser normalises the host to lowercase
  /// (`quilttconnector://ExitSuccess` → host `exitsuccess`), so comparison is
  /// done case-insensitively for cross-platform safety.
  ///
  /// Returns `null` for non-SDK hosts such as `navigate` or `authenticate`.
  static ConnectorSDKEventType? fromUrlHost(String host) =>
      switch (host.toLowerCase()) {
        'load' => ConnectorSDKEventType.loaded,
        'exitsuccess' => ConnectorSDKEventType.exitSuccessful,
        'exitabort' => ConnectorSDKEventType.exitAborted,
        'exiterror' => ConnectorSDKEventType.exitErrored,
        _ => null,
      };

  /// Parses a canonical string value back to [ConnectorSDKEventType].
  ///
  /// Returns `null` for unknown values.
  static ConnectorSDKEventType? fromValue(String value) {
    for (final type in ConnectorSDKEventType.values) {
      if (type.value == value) return type;
    }
    return null;
  }
}

/// Why an `ExitError` happened.
///
/// [code] is passed through as the Connector sent it, so it can be a code this
/// SDK version does not know, such as `feature_not_enabled`.
class ConnectorSDKCallbackError {
  /// Machine-readable failure class.
  final String code;

  /// Human-readable failure description.
  final String message;

  /// Creates a [ConnectorSDKCallbackError] instance.
  const ConnectorSDKCallbackError({required this.code, required this.message});

  /// Builds an error from a Connector [code], with a matching message.
  factory ConnectorSDKCallbackError.fromCode(String code) {
    final message = switch (code) {
      'feature_not_enabled' =>
        'The requested institution requires a feature that is not enabled.',
      'institution_unresolvable' =>
        'The requested institution could not be found.',
      'preflight_failed' => 'The Connector could not be reached.',
      'asset_load_failed' => 'A required Connector asset could not be loaded.',
      'webview_failed' => 'The Connector could not be displayed.',
      'startup_timeout' => 'The Connector did not finish loading.',
      _ => 'The Connector could not open the requested institution.',
    };
    return ConnectorSDKCallbackError(code: code, message: message);
  }
}

/// Metadata included with every Connector SDK callback event.
class ConnectorSDKCallbackMetadata {
  /// The ID of the connector that triggered the event.
  String connectorId;

  /// The connection ID associated with the event, if available.
  String? connectionId;

  /// The profile ID associated with the event, if available.
  String? profileId;

  /// Why the Connector exited with an error, if it reported a reason.
  ConnectorSDKCallbackError? error;

  /// Creates a [ConnectorSDKCallbackMetadata] instance.
  ConnectorSDKCallbackMetadata({
    required this.connectorId,
    this.connectionId,
    this.profileId,
    this.error,
  });
}

/// Callback payload delivered for intermediate Connector events.
class ConnectorSDKOnEventCallback {
  /// The event type.
  ConnectorSDKEventType type;

  /// Metadata associated with the event.
  ConnectorSDKCallbackMetadata eventMetadata;

  /// Creates a [ConnectorSDKOnEventCallback] instance.
  ConnectorSDKOnEventCallback({
    required this.type,
    required this.eventMetadata,
  });
}

/// Callback payload delivered when the Connector exits via an event.
class ConnectorSDKOnEventExitCallback {
  /// The exit event type.
  ConnectorSDKEventType type;

  /// Metadata associated with the exit event.
  ConnectorSDKCallbackMetadata eventMetadata;

  /// Creates a [ConnectorSDKOnEventExitCallback] instance.
  ConnectorSDKOnEventExitCallback({
    required this.type,
    required this.eventMetadata,
  });
}

/// Callback payload delivered when the Connector exits after a successful connection.
class ConnectorSDKOnExitSuccessCallback {
  /// Metadata for the successful connection.
  ConnectorSDKCallbackMetadata eventMetadata;

  /// Creates a [ConnectorSDKOnExitSuccessCallback] instance.
  ConnectorSDKOnExitSuccessCallback({required this.eventMetadata});
}

/// Callback payload delivered when the user aborts the Connector flow.
class ConnectorSDKOnExitAbortCallback {
  /// Metadata for the aborted session.
  ConnectorSDKCallbackMetadata eventMetadata;

  /// Creates a [ConnectorSDKOnExitAbortCallback] instance.
  ConnectorSDKOnExitAbortCallback({required this.eventMetadata});
}

/// Callback payload delivered when the Connector exits with an error.
class ConnectorSDKOnExitErrorCallback {
  /// Metadata for the errored session.
  ConnectorSDKCallbackMetadata eventMetadata;

  /// Creates a [ConnectorSDKOnExitErrorCallback] instance.
  ConnectorSDKOnExitErrorCallback({required this.eventMetadata});
}
