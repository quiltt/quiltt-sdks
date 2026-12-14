@TestOn('browser')
library;

import 'dart:js_interop';
import 'dart:js_interop_unsafe';

import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:quiltt_connector/configuration.dart';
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
        authenticate: function (token) {
          this.tokens.push(token === null ? 'null' : token === undefined ? 'undefined' : token);
        },
        connect: function () {
          var noop = function () {};
          return { open: noop, onEvent: noop, onLoad: noop, onExitSuccess: noop, onExitAbort: noop, onExitError: noop };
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

  Future<void> open(WidgetTester tester, QuilttConnector connector) async {
    await tester.pumpWidget(
      MaterialApp(
        home: Builder(
          builder: (context) => TextButton(
            onPressed: () => connector.connect(context, config),
            child: const Text('Open'),
          ),
        ),
      ),
    );
    await tester.tap(find.text('Open'));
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
}
