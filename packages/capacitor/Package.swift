// swift-tools-version: 5.9
import PackageDescription

// Capacitor 8 apps use Swift Package Manager by default. `cap sync` adds this
// package to the app's CapApp-SPM package under the name it derives from the
// npm package name (`@quiltt/capacitor` -> `QuilttCapacitor`), so the package
// and product must use that name and live at the npm package root.
let package = Package(
    name: "QuilttCapacitor",
    platforms: [.iOS(.v15)],
    products: [
        .library(
            name: "QuilttCapacitor",
            targets: ["QuilttConnectorPlugin"])
    ],
    dependencies: [
        .package(url: "https://github.com/ionic-team/capacitor-swift-pm.git", from: "8.0.0")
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
