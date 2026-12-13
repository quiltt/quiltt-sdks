import 'dart:convert';

import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:quiltt_connector/configuration.dart';
import 'package:quiltt_connector/quiltt_connector.dart';
import 'package:webview_flutter_platform_interface/webview_flutter_platform_interface.dart';

// Drives QuilttConnector on mobile through a fake WebView, so authenticate is
// checked all the way to the script the Connector page runs.
void main() {
  late _FakeWebViewPlatform platform;
  final config = QuilttConnectorConfiguration(
    connectorId: 'test-connector',
    appLauncherUrl: 'https://example.com/callback',
  );

  setUp(() {
    platform = _FakeWebViewPlatform();
    WebViewPlatform.instance = platform;
  });

  Map<String, Object?> optionsIn(String script) {
    final match = RegExp(r'var options = (.*);').firstMatch(script);
    return jsonDecode(match!.group(1)!) as Map<String, Object?>;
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
    await tester.pumpAndSettle();
  }

  testWidgets('authenticate(null) signs the open Connector out', (
    tester,
  ) async {
    final connector = QuilttConnector()..authenticate('test-token');
    await open(tester, connector);
    await platform.controller.send('quilttconnector://Load');
    expect(optionsIn(platform.controller.scripts.last)['token'], 'test-token');

    connector.authenticate(null);
    await tester.pump();

    final options = optionsIn(platform.controller.scripts.last);
    expect(options.containsKey('token'), isTrue);
    expect(options['token'], isNull);
  });

  testWidgets('authenticate(null) signs out a session the Connector started', (
    tester,
  ) async {
    final connector = QuilttConnector();
    await open(tester, connector);
    await platform.controller.send('quilttconnector://Load');
    expect(
      optionsIn(platform.controller.scripts.last).containsKey('token'),
      isFalse,
    );

    connector.authenticate(null);
    await tester.pump();

    final options = optionsIn(platform.controller.scripts.last);
    expect(options.containsKey('token'), isTrue);
    expect(options['token'], isNull);
  });

  testWidgets('a sign-out before connect applies on Load', (tester) async {
    final connector = QuilttConnector()..authenticate(null);
    await open(tester, connector);
    await platform.controller.send('quilttconnector://Load');

    final options = optionsIn(platform.controller.scripts.last);
    expect(options.containsKey('token'), isTrue);
    expect(options['token'], isNull);
  });

  testWidgets('a sign-out waits for a new page to Load, then applies', (
    tester,
  ) async {
    final connector = QuilttConnector()..authenticate('test-token');
    await open(tester, connector);
    await platform.controller.send('quilttconnector://Load');

    platform.controller.startPage('https://test-connector.quiltt.app/');
    connector.authenticate(null);
    await tester.pump();
    final sent = platform.controller.scripts.length;
    expect(optionsIn(platform.controller.scripts.last)['token'], 'test-token');

    await platform.controller.send('quilttconnector://Load');

    expect(platform.controller.scripts.length, sent + 1);
    final options = optionsIn(platform.controller.scripts.last);
    expect(options.containsKey('token'), isTrue);
    expect(options['token'], isNull);
  });
}

class _FakeWebViewPlatform extends WebViewPlatform {
  late _FakeController controller;

  @override
  PlatformWebViewController createPlatformWebViewController(
    PlatformWebViewControllerCreationParams params,
  ) => controller = _FakeController(params);

  @override
  PlatformNavigationDelegate createPlatformNavigationDelegate(
    PlatformNavigationDelegateCreationParams params,
  ) => _FakeNavigationDelegate(params);

  @override
  PlatformWebViewWidget createPlatformWebViewWidget(
    PlatformWebViewWidgetCreationParams params,
  ) => _FakeWebViewWidget(params);
}

class _FakeController extends PlatformWebViewController {
  _FakeController(super.params) : super.implementation();

  final scripts = <String>[];
  _FakeNavigationDelegate? _delegate;

  /// Sends a navigation from the page, as the Connector does for its events.
  Future<void> send(String url) async {
    await _delegate!.onNavigationRequest!(
      NavigationRequest(url: url, isMainFrame: true),
    );
  }

  /// Starts loading a new page, as a redirect or reload does.
  void startPage(String url) => _delegate!.onPageStarted!(url);

  @override
  Future<void> runJavaScript(String javaScript) async =>
      scripts.add(javaScript);

  @override
  Future<void> setPlatformNavigationDelegate(
    PlatformNavigationDelegate handler,
  ) async => _delegate = handler as _FakeNavigationDelegate;

  @override
  Future<void> setJavaScriptMode(JavaScriptMode javaScriptMode) async {}

  @override
  Future<void> loadRequest(LoadRequestParams params) async {}

  @override
  Future<void> clearLocalStorage() async {}
}

class _FakeNavigationDelegate extends PlatformNavigationDelegate {
  _FakeNavigationDelegate(super.params) : super.implementation();

  NavigationRequestCallback? onNavigationRequest;
  PageEventCallback? onPageStarted;

  @override
  Future<void> setOnNavigationRequest(
    NavigationRequestCallback callback,
  ) async => onNavigationRequest = callback;

  @override
  Future<void> setOnPageStarted(PageEventCallback callback) async =>
      onPageStarted = callback;

  @override
  Future<void> setOnPageFinished(PageEventCallback callback) async {}

  @override
  Future<void> setOnProgress(ProgressCallback callback) async {}

  @override
  Future<void> setOnWebResourceError(WebResourceErrorCallback callback) async {}
}

class _FakeWebViewWidget extends PlatformWebViewWidget {
  _FakeWebViewWidget(super.params) : super.implementation();

  @override
  Widget build(BuildContext context) => const SizedBox();
}
