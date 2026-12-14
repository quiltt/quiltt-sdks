@TestOn('browser')
library;

import 'dart:convert';
import 'dart:js_interop';
import 'dart:js_interop_unsafe';

import 'package:flutter_test/flutter_test.dart';
import 'package:quiltt_connector/src/platform/connector_options.dart';

// Runs the options scripts the mobile Connector would evaluate in a real JS
// engine, against a page with a fake `window`.
void main() {
  const connectorOrigin = 'https://test-connector.quiltt.app';

  setUpAll(() {
    globalContext.callMethod<JSAny?>(
      'eval'.toJS,
      '''
      window.__runOnPage = function (origin, scripts) {
        var page = {
          location: { origin: origin },
          posted: [],
          postMessage: function (message) {
            page.posted.push(JSON.stringify(message));
          },
        };
        scripts.forEach(function (script) {
          new Function('window', script)(page);
        });
        return page.posted;
      };
      '''
          .toJS,
    );
  });

  /// Runs [scripts] in one page and returns the messages it posted.
  List<Map<String, Object?>> runOnPage(
    List<String> scripts, {
    String origin = connectorOrigin,
  }) {
    final posted = globalContext.callMethod<JSArray>(
      '__runOnPage'.toJS,
      origin.toJS,
      scripts.map((script) => script.toJS).toList().toJS,
    );
    return (posted.dartify() as List<Object?>)
        .map((json) => jsonDecode(json as String) as Map<String, Object?>)
        .toList();
  }

  late List<String> scripts;
  late ConnectorOptionsSender sender;

  setUp(() {
    scripts = [];
    sender = ConnectorOptionsSender((script) async => scripts.add(script));
  });

  test('posts nothing to a page outside the Connector origin', () async {
    sender.start(connectorId: 'test-connector', token: 'test-token');
    await sender.load();

    expect(runOnPage(scripts, origin: 'https://example.com'), isEmpty);
  });

  test('posts a repeated Load once per page', () async {
    sender.start(connectorId: 'test-connector', token: 'test-token');
    await sender.load();
    await sender.load();

    expect(runOnPage(scripts), hasLength(1));
    expect(runOnPage(scripts.sublist(1)), hasLength(1));
  });

  test('posts a token, then null to sign out', () async {
    sender.start(connectorId: 'test-connector', token: 'test-token');
    await sender.load();
    await sender.authenticate(null);

    final posted = runOnPage(scripts);
    expect(posted.map((options) => options['token']), ['test-token', null]);
    expect(posted.last.containsKey('token'), isTrue);
  });

  test('posts a repeated sign-out each time', () async {
    sender.start(connectorId: 'test-connector', token: 'test-token');
    await sender.load();
    await sender.authenticate(null);
    await sender.authenticate(null);

    // The user may have signed in through the Connector between sign-outs.
    expect(runOnPage(scripts), hasLength(3));
  });

  test('posts a sign-out of a session the Connector started', () async {
    sender.start(connectorId: 'test-connector');
    await sender.load();
    await sender.authenticate(null);

    final posted = runOnPage(scripts);
    expect(posted.first.containsKey('token'), isFalse);
    expect(posted.last.containsKey('token'), isTrue);
    expect(posted.last['token'], isNull);
  });

  test('keeps quotes in values inside the message', () async {
    const institution = '\'"</script><script>alert(1)</script>';
    sender.start(connectorId: 'test-connector', institution: institution);
    await sender.load();

    expect(runOnPage(scripts).single['institution'], institution);
  });
}
