// swift-tools-version: 5.9
import PackageDescription

// Capacitor 8 apps use Swift Package Manager by default. `cap sync` adds this
// package to the app's CapApp-SPM package under the name it derives from the
// npm package name (`@quiltt/capacitor` -> `QuilttCapacitor`), so the package
// and product must use that name and live at the npm package root.
//
// Because the manifest sits at the npm package root it is also visible to
// Capacitor 7 and 6 apps that opt into SPM, which the package still supports.
// So the platform floor and the Capacitor dependency stay wide enough for them:
// iOS 13 is Capacitor 6's minimum, and the range spans 6.x through 8.x so that
// SwiftPM resolves whichever major the host app already uses.
let package = Package(
    name: "QuilttCapacitor",
    platforms: [.iOS(.v13)],
    products: [
        .library(
            name: "QuilttCapacitor",
            targets: ["QuilttConnectorPlugin"])
    ],
    dependencies: [
        .package(url: "https://github.com/ionic-team/capacitor-swift-pm.git", "6.0.0"..<"9.0.0")
    ],
    targets: [
        .target(
            name: "QuilttConnectorPlugin",
            dependencies: [
                .product(name: "Capacitor", package: "capacitor-swift-pm"),
                .product(name: "Cordova", package: "capacitor-swift-pm"),
            ],
            path: "ios/Sources/QuilttConnectorPlugin")
    ]
)
