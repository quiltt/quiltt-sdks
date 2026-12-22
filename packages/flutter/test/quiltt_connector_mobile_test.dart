import 'dart:convert';

import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:quiltt_connector/configuration.dart';
import 'package:quiltt_connector/event.dart';
import 'package:quiltt_connector/quiltt_connector.dart';
import 'package:webview_flutter_platform_interface/webview_flutter_platform_interface.dart';

import 'url_fixtures.dart';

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

  Future<void> open(
    WidgetTester tester,
    QuilttConnector connector, {
    QuilttConnectorConfiguration? configuration,
    bool reconnect = false,
    void Function(ConnectorSDKOnExitErrorCallback)? onExitError,
  }) async {
    final target = configuration ?? config;
    await tester.pumpWidget(
      MaterialApp(
        home: Builder(
          builder: (context) => TextButton(
            onPressed: () => reconnect
                ? connector.reconnect(context, target, onExitError: onExitError)
                : connector.connect(context, target, onExitError: onExitError),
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

  testWidgets('reconnect hands the Connection ID and token on Load', (
    tester,
  ) async {
    final connector = QuilttConnector()..authenticate('test-token');
    await open(
      tester,
      connector,
      reconnect: true,
      configuration: QuilttConnectorConfiguration(
        connectorId: 'test-connector',
        appLauncherUrl: 'https://example.com/callback',
        connectionId: 'connection-1',
      ),
    );
    await platform.controller.send('quilttconnector://Load');

    final options = optionsIn(platform.controller.scripts.last);
    expect(options['token'], 'test-token');
    expect(options['connectionId'], 'connection-1');
  });

  testWidgets('a failed authenticate script does not throw', (tester) async {
    final connector = QuilttConnector()..authenticate('test-token');
    await open(tester, connector);
    await platform.controller.send('quilttconnector://Load');

    platform.controller.failJavaScript = true;
    connector.authenticate('next-token');
    await tester.pump();

    expect(tester.takeException(), isNull);
  });

  testWidgets('a failed Load script does not throw', (tester) async {
    final connector = QuilttConnector();
    await open(tester, connector);

    platform.controller.failJavaScript = true;
    await platform.controller.send('quilttconnector://Load');

    expect(tester.takeException(), isNull);
  });

  group('ExitError metadata', () {
    Future<ConnectorSDKCallbackError?> errorFor(
      WidgetTester tester,
      String url,
    ) async {
      ConnectorSDKCallbackError? error;
      final connector = QuilttConnector()..authenticate('test-token');
      await open(
        tester,
        connector,
        onExitError: (event) => error = event.eventMetadata.error,
      );
      await platform.controller.send('quilttconnector://Load');
      await platform.controller.send(url);
      await tester.pumpAndSettle();
      return error;
    }

    testWidgets('has no error without a code', (tester) async {
      expect(await errorFor(tester, 'quilttconnector://ExitError'), isNull);
    });

    testWidgets('parses errorCode', (tester) async {
      final error = await errorFor(
        tester,
        'quilttconnector://ExitError?errorCode=feature_not_enabled',
      );
      expect(error?.code, 'feature_not_enabled');
      expect(
        error?.message,
        'The requested institution requires a feature that is not enabled.',
      );
    });

    testWidgets('preserves an unknown errorCode', (tester) async {
      final error = await errorFor(
        tester,
        'quilttconnector://ExitError?errorCode=future_code',
      );
      expect(error?.code, 'future_code');
    });

    testWidgets('prefers reason over errorCode', (tester) async {
      final error = await errorFor(
        tester,
        'quilttconnector://ExitError?reason=startup_timeout&errorCode=feature_not_enabled',
      );
      expect(error?.code, 'startup_timeout');
      expect(error?.message, 'The Connector did not finish loading.');
    });
  });

  testWidgets('an exit event closes the Connector and unloads options', (
    tester,
  ) async {
    final connector = QuilttConnector()..authenticate('test-token');
    await open(tester, connector);
    await platform.controller.send('quilttconnector://Load');

    await platform.controller.send('quilttconnector://ExitSuccess');
    await tester.pumpAndSettle();

    final sent = platform.controller.scripts.length;
    connector.authenticate(null);
    await tester.pump();
    expect(platform.controller.scripts.length, sent);
  });

  testWidgets(
    'a system back gesture closes the Connector and unloads options',
    (tester) async {
      final connector = QuilttConnector()..authenticate('test-token');
      await open(tester, connector);
      await platform.controller.send('quilttconnector://Load');

      await tester.binding.handlePopRoute();
      await tester.pumpAndSettle();

      final sent = platform.controller.scripts.length;
      connector.authenticate('next-token');
      await tester.pump();
      expect(platform.controller.scripts.length, sent);
    },
  );
  group('URL encoding', () {
    const urlLauncherChannel = MethodChannel('plugins.flutter.io/url_launcher');
    final launched = <String>[];

    setUp(() {
      TestDefaultBinaryMessengerBinding.instance.defaultBinaryMessenger
          .setMockMethodCallHandler(urlLauncherChannel, (call) async {
            launched.add((call.arguments as Map)['url'] as String);
            return true;
          });
    });

    tearDown(() {
      launched.clear();
      TestDefaultBinaryMessengerBinding.instance.defaultBinaryMessenger
          .setMockMethodCallHandler(urlLauncherChannel, null);
    });

    // The Connector appends `source` and `channelId` after `url`.
    String navigate(String encodedTarget) =>
        'quilttconnector://Navigate?url=$encodedTarget&source=quiltt&channelId=channel_test';

    final wrappers = <String, String Function(String)>{
      'encoded once': Uri.encodeComponent,
      'encoded by the MX handler and the Connector': (target) =>
          connectorSmartEncode(Uri.encodeComponent(target)),
      'encoded three times': (target) => encodeTimes(target, 3),
    };

    wrappers.forEach((wrapper, wrap) {
      completeUrls.forEach((shape, target) {
        testWidgets('opens a Navigate target $wrapper with $shape unchanged', (
          tester,
        ) async {
          await open(tester, QuilttConnector());
          await platform.controller.send(navigate(wrap(target)));

          expect(launched, equals([target]));
        });
      });
    });

    testWidgets(
      'keeps the nested redirect parameters of a once-encoded target inside redirect_uri',
      (tester) async {
        await open(tester, QuilttConnector());
        await platform.controller.send(
          navigate(
            Uri.encodeComponent(
              completeUrls['a nested redirect_uri with its own query']!,
            ),
          ),
        );

        final opened = Uri.parse(launched.single).queryParameters;
        expect(opened.containsKey('step'), isFalse);
        expect(opened.containsKey('member'), isFalse);
        expect(
          opened['redirect_uri'],
          equals(
            'https://aggregator.example.com/oauth/callback?step=consent&member=MBR-1',
          ),
        );
        expect(opened['state'], equals('a+b=='));
      },
    );

    testWidgets('hands a malformed Navigate target over as given', (
      tester,
    ) async {
      await open(tester, QuilttConnector());
      await platform.controller.send(navigate('%25E0%25A4%25A'));

      expect(launched, equals(['%E0%A4%A']));
    });

    completeUrls.forEach((shape, launcher) {
      for (final layers in [0, 1, 2]) {
        testWidgets(
          'passes an app launcher URL encoded $layers time(s) with $shape to the Connector unchanged',
          (tester) async {
            await open(
              tester,
              QuilttConnector(),
              configuration: QuilttConnectorConfiguration(
                connectorId: 'test-connector',
                appLauncherUrl: encodeTimes(launcher, layers),
              ),
            );

            final query = platform.controller.requests.last.uri.queryParameters;
            expect(query['app_launcher_url'], equals(launcher));
            expect(query.containsKey('step'), isFalse);
          },
        );
      }
    });

    testWidgets(
      'passes a malformed app launcher URL to the Connector as given',
      (tester) async {
        await open(
          tester,
          QuilttConnector(),
          configuration: QuilttConnectorConfiguration(
            connectorId: 'test-connector',
            appLauncherUrl: '%E0%A4%A',
          ),
        );

        final query = platform.controller.requests.last.uri.queryParameters;
        expect(query['app_launcher_url'], equals('%E0%A4%A'));
      },
    );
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
  final requests = <LoadRequestParams>[];
  bool failJavaScript = false;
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
  Future<void> runJavaScript(String javaScript) async {
    if (failJavaScript) throw Exception('WebView unavailable');
    scripts.add(javaScript);
  }

  @override
  Future<void> setPlatformNavigationDelegate(
    PlatformNavigationDelegate handler,
  ) async => _delegate = handler as _FakeNavigationDelegate;

  @override
  Future<void> setJavaScriptMode(JavaScriptMode javaScriptMode) async {}

  @override
  Future<void> loadRequest(LoadRequestParams params) async =>
      requests.add(params);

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
