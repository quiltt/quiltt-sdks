import Foundation
import JavaScriptCore
import WebKit

/// A page with a fake `window`, so the options script's origin and repeat checks run.
final class FakePage {
    private let context: JSContext
    private(set) var errors: [String] = []

    init(origin: String) {
        context = JSContext()!
        context.exceptionHandler = { [weak self] _, exception in
            self?.errors.append(exception?.toString() ?? "unknown error")
        }
        context.evaluateScript(
            """
            var posted = [];
            var window = {
              location: { origin: "\(origin)" },
              postMessage: function (message) { posted.push(JSON.stringify(message)); }
            };
            """)
    }

    func run(_ script: String?) {
        guard let script = script else { return }
        context.evaluateScript(script)
    }

    var posted: [[String: Any]] {
        let json = context.evaluateScript("JSON.stringify(posted)")?.toString() ?? "[]"
        let messages = (try? JSONSerialization.jsonObject(with: Data(json.utf8))) as? [String] ?? []
        return messages.compactMap {
            (try? JSONSerialization.jsonObject(with: Data($0.utf8))) as? [String: Any]
        }
    }
}

final class OptionsNavigationAction: WKNavigationAction {
    private let stubRequest: URLRequest

    init(request: URLRequest) {
        self.stubRequest = request
        super.init()
    }

    override var request: URLRequest { stubRequest }
}
