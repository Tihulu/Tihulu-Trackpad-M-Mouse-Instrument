import XCTest
import UIKit

final class AirTransportUITests: XCTestCase {
    @MainActor
    func testTransportAfterRotationAndTextResize() async throws {
        let app = XCUIApplication()
        let device = XCUIDevice.shared
        defer { device.orientation = .portrait }
        var measurements = ["Air transport accessibility frames (points)"]
        for accessible in [false, true] {
            let category: UIContentSizeCategory = accessible ? .accessibilityExtraExtraExtraLarge : .large
            app.launchArguments = ["-UIPreferredContentSizeCategoryName", category.rawValue]
            device.orientation = .portrait
            app.launch()
            let start = app.buttons["air-start"]
            let stop = app.buttons["air-stop"]
            XCTAssertTrue(start.waitForExistence(timeout: 10))
            for portrait in [true, false] {
                device.orientation = portrait ? .portrait : .landscapeLeft
                let window = app.windows.firstMatch
                let stacked = accessible && (portrait || UIDevice.current.userInterfaceIdiom == .pad)
                func placed() -> Bool {
                    let bounds = window.frame
                    let first = start.frame
                    let second = stop.frame
                    guard !bounds.isEmpty, (bounds.height > bounds.width) == portrait,
                          bounds.contains(first), bounds.contains(second),
                          min(first.width, first.height, second.width, second.height) >= 44 else { return false }
                    return stacked ? second.minY >= first.maxY : second.minX >= first.maxX
                }
                let deadline = Date().addingTimeInterval(15)
                while !placed() && Date() < deadline {
                    try await Task.sleep(for: .milliseconds(200))
                }
                XCTAssertTrue(placed(),
                    "category \(category.rawValue), portrait \(portrait), window \(window.frame), start \(start.frame), stop \(stop.frame)")
                measurements.append("AIR_TRANSPORT category=\(category.rawValue) portrait=\(portrait) window=\(window.frame) start=\(start.frame) stop=\(stop.frame)")
            }
            app.terminate()
        }
        let attachment = XCTAttachment(string: measurements.joined(separator: "\n"))
        attachment.name = "Air transport geometry"
        attachment.lifetime = .keepAlways
        add(attachment)
    }
}
