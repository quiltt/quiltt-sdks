@TestOn('browser')
library;

import 'dart:js_interop';
import 'dart:js_interop_unsafe';

import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:quiltt_connector/configuration.dart';
import 'package:quiltt_connector/event.dart';
import 'package:quiltt_connector/quiltt_connector.dart';

// Checks that QuilttConnector on web hands the session to Quiltt JS, which owns
// signing the Connector in and out.
void main() {
  final config = QuilttConnectorConfiguration(
    connectorId: 'test-connector',
    appLauncherUrl: 'https://example.com/callback',
  );

  setUp(() {
    // A stand-in for the Quiltt JS SDK that records what authenticate receives.
    globalContext.callMethod<JSAny?>(
      'eval'.toJS,
      '''
      window.Quiltt = {
        tokens: [],
        exitErrorCallbacks: [],
        authenticate: function (token) {
          this.tokens.push(token === null ? 'null' : token === undefined ? 'undefined' : token);
        },
        connect: function () {
          var self = this;
          var noop = function () {};
          return {
            open: noop,
            onEvent: noop,
            onLoad: noop,
            onExitSuccess: noop,
            onExitAbort: noop,
            onExitError: function (callback) { self.exitErrorCallbacks.push(callback); },
          };
        },
        emitExitError: function (metadata) {
          this.exitErrorCallbacks.forEach(function (callback) { callback(metadata); });
        },
      };
      '''
          .toJS,
    );
  });

  List<Object?> tokens() {
    final quiltt = globalContext['Quiltt'] as JSObject;
    return (quiltt['tokens'] as JSArray).dartify() as List<Object?>;
  }

  void emitExitError([Map<String, Object?> metadata = const {}]) {
    final quiltt = globalContext['Quiltt'] as JSObject;
    quiltt.callMethod<JSAny?>(
      'emitExitError'.toJS,
      metadata.jsify() as JSObject,
    );
  }

  Future<void> open(
    WidgetTester tester,
    QuilttConnector connector, {
    void Function(ConnectorSDKOnExitErrorCallback)? onExitError,
  }) async {
    await tester.pumpWidget(
      MaterialApp(
        home: Builder(
          builder: (context) => TextButton(
            onPressed: () =>
                connector.connect(context, config, onExitError: onExitError),
            child: const Text('Open'),
          ),
        ),
      ),
    );
    await tester.tap(find.text('Open'));
    await tester.pump();
    await tester.pump();
  }

  testWidgets('a sign-out before connect reaches Quiltt JS as null', (
    tester,
  ) async {
    final connector = QuilttConnector()
      ..authenticate('test-token')
      ..authenticate(null);

    await open(tester, connector);

    expect(tokens().last, 'null');
  });

  testWidgets('authenticate passes a token, then null, to Quiltt JS', (
    tester,
  ) async {
    final connector = QuilttConnector();
    await open(tester, connector);

    connector.authenticate('test-token');
    connector.authenticate(null);

    expect(tokens().sublist(tokens().length - 2), ['test-token', 'null']);
  });

  group('ExitError metadata', () {
    Future<ConnectorSDKCallbackMetadata?> metadataFor(
      WidgetTester tester,
      Map<String, Object?> jsMetadata,
    ) async {
      ConnectorSDKCallbackMetadata? metadata;
      final connector = QuilttConnector();
      await open(
        tester,
        connector,
        onExitError: (event) => metadata = event.eventMetadata,
      );
      emitExitError(jsMetadata);
      await tester.pump();
      return metadata;
    }

    testWidgets('keeps a supplied error message', (tester) async {
      final metadata = await metadataFor(tester, {
        'profileId': 'profile-1',
        'connectionId': 'connection-1',
        'error': {
          'code': 'feature_not_enabled',
          'message': 'Custom failure message',
        },
      });

      expect(metadata?.connectorId, 'test-connector');
      expect(metadata?.profileId, 'profile-1');
      expect(metadata?.connectionId, 'connection-1');
      expect(metadata?.error?.code, 'feature_not_enabled');
      expect(metadata?.error?.message, 'Custom failure message');
    });

    testWidgets('fills a missing message for a known code', (tester) async {
      final metadata = await metadataFor(tester, {
        'error': {'code': 'feature_not_enabled'},
      });

      expect(metadata?.error?.code, 'feature_not_enabled');
      expect(
        metadata?.error?.message,
        'The requested institution requires a feature that is not enabled.',
      );
    });

    testWidgets('fills a startup code message', (tester) async {
      final metadata = await metadataFor(tester, {
        'error': {'code': 'startup_timeout'},
      });

      expect(metadata?.error?.code, 'startup_timeout');
      expect(metadata?.error?.message, 'The Connector did not finish loading.');
    });

    testWidgets('preserves an unknown code with the fallback message', (
      tester,
    ) async {
      final metadata = await metadataFor(tester, {
        'error': {'code': 'future_code'},
      });

      expect(metadata?.error?.code, 'future_code');
      expect(
        metadata?.error?.message,
        'The Connector could not open the requested institution.',
      );
    });

    testWidgets('has no error when the error is absent', (tester) async {
      final metadata = await metadataFor(tester, {'profileId': 'profile-1'});

      expect(metadata?.profileId, 'profile-1');
      expect(metadata?.error, isNull);
    });

    testWidgets('has no error when the error has no code', (tester) async {
      final metadata = await metadataFor(tester, {
        'error': {'message': 'No code'},
      });

      expect(metadata?.error, isNull);
    });
  });
}
