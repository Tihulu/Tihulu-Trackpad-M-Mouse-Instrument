import XCTest
import UIKit

final class AirTransportUITests: XCTestCase {
    @MainActor
    func testDeniedQRStillOffersManualTouchPairing() {
        let app = XCUIApplication()
        app.resetAuthorizationStatus(for: .camera)
        XCUIDevice.shared.orientation = .portrait
        app.launch()
        app.segmentedControls.buttons["Paired Mac"].tap()
        app.segmentedControls.buttons["Touch piano"].tap()
        let scan = app.buttons["Scan Mac address QR"]
        scan.tap()
        let alert = XCUIApplication(bundleIdentifier: "com.apple.springboard").alerts.firstMatch
        let deny = alert.buttons.matching(NSPredicate(format: "label IN %@", ["Don’t Allow", "Don't Allow"])).firstMatch
        guard deny.waitForExistence(timeout: 30) else {
            XCTFail("The camera permission prompt never offered a denial action after resetting authorization.")
            return
        }
        deny.tap()
        let hint = app.staticTexts["Camera access is off. Type the Mac controller address and one-time invitation, then tap Connect to Mac."]
        XCTAssertTrue(hint.waitForExistence(timeout: 10))
        scan.tap()
        XCTAssertTrue(hint.exists)
        XCTAssertTrue(app.textFields["Mac controller address"].isEnabled)
        XCTAssertTrue(app.secureTextFields["One-time invitation from Mac"].isEnabled)
        XCTAssertFalse(app.buttons["air-stop"].isEnabled)
        app.segmentedControls.buttons["Camera / Air"].tap()
        XCTAssertFalse(hint.exists)
        app.terminate()
        app.resetAuthorizationStatus(for: .camera)
    }

    @MainActor
    func testTouchPairingShowsPianoTransportBeforeConnection() {
        let app = XCUIApplication()
        XCUIDevice.shared.orientation = .portrait
        app.launch()
        let primary = app.buttons["air-start"]
        XCTAssertTrue(primary.waitForExistence(timeout: 10))
        XCTAssertEqual(primary.label, "Start sensors")
        app.segmentedControls.buttons["Paired Mac"].tap()
        app.segmentedControls.buttons["Touch piano"].tap()
        XCTAssertEqual(primary.label, "Open piano")
        XCTAssertFalse(primary.isEnabled)
        XCTAssertFalse(app.staticTexts["All preview keys released"].exists)
        XCTAssertFalse(app.buttons["air-stop"].isEnabled)
        app.segmentedControls.buttons["Camera / Air"].tap()
        XCTAssertEqual(primary.label, "Start playing")
        XCTAssertFalse(primary.isEnabled)
        app.segmentedControls.buttons["Local preview"].tap()
        XCTAssertEqual(primary.label, "Start sensors")
    }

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
