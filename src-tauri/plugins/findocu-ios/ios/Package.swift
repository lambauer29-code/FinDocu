// swift-tools-version:5.3
import PackageDescription

let package = Package(
  name: "tauri-plugin-findocu-ios",
  platforms: [
    .macOS(.v10_13),
    .iOS(.v13)
  ],
  products: [
    .library(
      name: "tauri-plugin-findocu-ios",
      type: .static,
      targets: ["tauri-plugin-findocu-ios"])
  ],
  dependencies: [
    .package(name: "Tauri", path: "../.tauri/tauri-api")
  ],
  targets: [
    .target(
      name: "tauri-plugin-findocu-ios",
      dependencies: [
        .byName(name: "Tauri")
      ],
      path: "Sources")
  ]
)
