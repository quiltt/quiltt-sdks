import Foundation

/// Builds the `Options` message and script that hand the session to the Connector.
///
/// The Connector reads `token`, `connectionId` and `institution` only from an `Options`
/// message, never from the URL, and replaces all three on every message.
enum QuilttConnectorOptions {
    /// A token that went away is sent as null, which signs the Connector out. With no
    /// token to hand or take back, `token` is left out so the Connector's own sign-in
    /// is untouched.
    static func message(
        connectorId: String,
        token: String?,
        handedToken: Bool,
        connectionId: String?,
        institution: String?
    ) -> [String: Any] {
        var options: [String: Any] = [
            "source": "quiltt",
            "type": "Options",
            "connectorId": connectorId,
        ]
        if let token = token {
            options["token"] = token
        } else if handedToken {
            options["token"] = NSNull()
        }
        if let connectionId = connectionId {
            options["connectionId"] = connectionId
        }
        if let institution = institution {
            options["institution"] = institution
        }
        return options
    }

    /// The script runs in whichever page is on screen, so it refuses to hand the session
    /// to anything but the Connector origin. Each message remounts the Connector, so unless
    /// `resend` is set, a page only hears about options it does not have yet. JSON keeps
    /// any quote in a value from breaking out of the script.
    static func script(
        connectorId: String, options: [String: Any], resend: Bool = false
    ) -> String? {
        guard let origin = json("https://\(connectorId).quiltt.app"),
            let encoded = json(options)
        else { return nil }
        let skip = resend ? "false" : "window.__quilttOptions === serialized"
        return """
            (function () {
              if (window.location.origin !== \(origin)) {
                return;
              }
              var options = \(encoded);
              var serialized = JSON.stringify(options);
              if (\(skip)) {
                return;
              }
              window.__quilttOptions = serialized;
              window.postMessage(options);
            })();
            """
    }

    private static func json(_ value: Any) -> String? {
        guard
            let data = try? JSONSerialization.data(
                withJSONObject: value, options: [.sortedKeys, .fragmentsAllowed])
        else { return nil }
        return String(data: data, encoding: .utf8)
    }
}
