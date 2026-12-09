// swift-tools-version: 6.0
import PackageDescription

let package = Package(
    name: "TihuluVocalMotor",
    platforms: [.macOS(.v13)],
    products: [.library(name: "TihuluVocalMotor", type: .dynamic, targets: ["TihuluVocalMotor"])],
    dependencies: [.package(path: "../../../studio")],
    targets: [.target(name: "TihuluVocalMotor", dependencies: [
        .product(name: "NoSpeakerCore", package: "studio"),
        .product(name: "NoSpeakerMac", package: "studio")
    ])]
)
