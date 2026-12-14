import 'dart:convert';

import 'package:flutter_test/flutter_test.dart';
import 'package:quiltt_connector/src/platform/connector_options.dart';

// Mirrors the Connector's token, authenticate, connect and reconnect specs.
void main() {
  Map<String, Object?> optionsIn(String script) {
    final match = RegExp(r'var options = (.*);').firstMatch(script);
    return jsonDecode(match!.group(1)!) as Map<String, Object?>;
  }

  group('buildConnectorOptions', () {
    test('hands the token with connect options', () {
      final options = buildConnectorOptions(
        connectorId: 'test-connector',
        token: 'test-token',
        institution: 'institution_test',
      );

      expect(options, {
        'source': 'quiltt',
        'type': 'Options',
        'token': 'test-token',
        'connectorId': 'test-connector',
        'institution': 'institution_test',
      });
    });

    test('hands the token with the reconnect Connection ID', () {
      final options = buildConnectorOptions(
        connectorId: 'test-connector',
        token: 'test-token',
        connectionId: 'connection_reconnect',
      );

      expect(options['token'], 'test-token');
      expect(options['connectionId'], 'connection_reconnect');
      expect(options.containsKey('institution'), isFalse);
    });

    test('leaves token out when there is no session to hand or take back', () {
      final options = buildConnectorOptions(connectorId: 'test-connector');

      // Null would sign out a session the Connector resumed itself.
      expect(options.containsKey('token'), isFalse);
    });

    test('sends a null token to sign out a session it handed over', () {
      final options = buildConnectorOptions(
        connectorId: 'test-connector',
        handedToken: true,
      );

      expect(options.containsKey('token'), isTrue);
      expect(options['token'], isNull);
    });
  });

  group('buildConnectorOptionsScript', () {
    test('posts only to the Connector origin, and only once per page', () {
      final script = buildConnectorOptionsScript(
        'test-connector',
        buildConnectorOptions(connectorId: 'test-connector'),
      );

      // A function scope lets the script run again in the same page.
      expect(script, startsWith('(function () {'));
      expect(
        script,
        contains(
          'if (window.location.origin !== "https://test-connector.quiltt.app")',
        ),
      );
      expect(script, contains('if (window.__quilttOptions === serialized)'));
      expect(script, contains('window.postMessage(options);'));
    });

    test('keeps quotes in values from breaking the script', () {
      final options = buildConnectorOptions(
        connectorId: 'test-connector',
        institution: 'O\'Brien "Federal"</script>',
      );

      final script = buildConnectorOptionsScript('test-connector', options);

      expect(optionsIn(script)['institution'], 'O\'Brien "Federal"</script>');
    });
  });

  group('ConnectorOptionsSender', () {
    late List<String> scripts;
    late ConnectorOptionsSender sender;

    setUp(() {
      scripts = [];
      sender = ConnectorOptionsSender((script) async => scripts.add(script));
    });

    test('sends nothing before Load, then the launch options', () async {
      sender.start(connectorId: 'test-connector', token: 'test-token');
      expect(scripts, isEmpty);

      await sender.load();

      expect(scripts, hasLength(1));
      expect(optionsIn(scripts.single)['token'], 'test-token');
    });

    test('sends the reconnect Connection ID with the token on Load', () async {
      sender.start(
        connectorId: 'test-connector',
        token: 'test-token',
        connectionId: 'connection_reconnect',
      );
      await sender.load();

      final options = optionsIn(scripts.single);
      expect(options['token'], 'test-token');
      expect(options['connectionId'], 'connection_reconnect');
    });

    test('holds a token set before Load for the Load', () async {
      sender.start(connectorId: 'test-connector');

      await sender.authenticate('late-token');
      expect(scripts, isEmpty);

      await sender.load();
      expect(optionsIn(scripts.single)['token'], 'late-token');
    });

    test('hands a token set after Load to the open Connector', () async {
      sender.start(
        connectorId: 'test-connector',
        connectionId: 'connection_reconnect',
      );
      await sender.load();
      expect(optionsIn(scripts.last).containsKey('token'), isFalse);

      await sender.authenticate('late-token');

      // Options replace all three fields, so the Connection ID goes along.
      final options = optionsIn(scripts.last);
      expect(options['token'], 'late-token');
      expect(options['connectionId'], 'connection_reconnect');
    });

    test('signs the open Connector out when the token goes away', () async {
      sender.start(connectorId: 'test-connector', token: 'test-token');
      await sender.load();

      await sender.authenticate(null);

      final options = optionsIn(scripts.last);
      expect(options.containsKey('token'), isTrue);
      expect(options['token'], isNull);
    });

    test('keeps a sign-out across a new page', () async {
      sender.start(connectorId: 'test-connector', token: 'test-token');
      await sender.load();
      sender.unload();

      // The next page may resume the session the last one was handed.
      sender.start(connectorId: 'test-connector');
      await sender.load();

      final options = optionsIn(scripts.last);
      expect(options.containsKey('token'), isTrue);
      expect(options['token'], isNull);
    });

    test('waits for the next Load after the Connector closes', () async {
      sender.start(connectorId: 'test-connector', token: 'test-token');
      await sender.load();
      sender.unload();

      await sender.authenticate('next-token');
      expect(scripts, hasLength(1));

      sender.start(connectorId: 'test-connector', token: 'next-token');
      await sender.load();
      expect(optionsIn(scripts.last)['token'], 'next-token');
    });

    test('signs out a session the Connector started itself', () async {
      sender.start(connectorId: 'test-connector');
      await sender.load();
      expect(optionsIn(scripts.last).containsKey('token'), isFalse);

      await sender.authenticate(null);

      final options = optionsIn(scripts.last);
      expect(options.containsKey('token'), isTrue);
      expect(options['token'], isNull);
    });

    test('applies a sign-out made before the Connector opens', () async {
      await sender.authenticate(null);
      sender.start(connectorId: 'test-connector');
      await sender.load();

      final options = optionsIn(scripts.last);
      expect(options.containsKey('token'), isTrue);
      expect(options['token'], isNull);
    });

    test('delivers a repeated sign-out, but not a repeated Load', () async {
      sender.start(connectorId: 'test-connector', token: 'test-token');
      await sender.load();
      await sender.load();
      await sender.authenticate(null);
      await sender.authenticate(null);

      // The user may have signed in through the Connector between sign-outs.
      expect(scripts[1], contains('window.__quilttOptions === serialized'));
      expect(
        scripts[2],
        isNot(contains('window.__quilttOptions === serialized')),
      );
      expect(
        scripts[3],
        isNot(contains('window.__quilttOptions === serialized')),
      );
    });

    test('waits for the Load of a page that starts loading', () async {
      sender.start(
        connectorId: 'test-connector',
        token: 'test-token',
        connectionId: 'connection_reconnect',
      );
      await sender.load();

      // The new page may not be listening yet, so a message now could be missed.
      sender.unload();
      await sender.authenticate('next-token');
      expect(scripts, hasLength(1));

      await sender.load();
      final options = optionsIn(scripts.last);
      expect(options['token'], 'next-token');
      expect(options['connectionId'], 'connection_reconnect');
    });

    test('sends a reconnect its own options after a connect', () async {
      sender.start(
        connectorId: 'test-connector',
        token: 'test-token',
        institution: 'institution_test',
      );
      await sender.load();

      sender.start(
        connectorId: 'test-connector',
        token: 'test-token',
        connectionId: 'connection_reconnect',
      );
      await sender.load();

      final options = optionsIn(scripts.last);
      expect(options['connectionId'], 'connection_reconnect');
      expect(options.containsKey('institution'), isFalse);
    });
  });
}
