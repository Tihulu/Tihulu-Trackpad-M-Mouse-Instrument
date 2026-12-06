import XCTest
@testable import NoSpeakerCore

final class StudioGamepadDeliveryGateTests: XCTestCase {
    func testNativeSnapshotAndHeartbeat() {
        var gate = StudioGamepadDeliveryGate()
        let idle = StudioGamepadSnapshot(index: 0, name: "", connected: false, buttons: [], axes: [])
        let held = StudioGamepadSnapshot(index: 0, name: "Xbox", connected: true, buttons: [1], axes: [0])
        XCTAssertTrue(gate.admit([idle], at: 0))
        XCTAssertFalse(gate.admit([idle], at: 1))
        XCTAssertTrue(gate.admit([held], at: 2))
        XCTAssertFalse(gate.admit([held], at: 2.1))
        XCTAssertTrue(gate.admit([held], at: 2.2))
        XCTAssertTrue(gate.admit([idle], at: 2.21))
        gate.reset()
        XCTAssertTrue(gate.admit([idle], at: 2.22))
    }
    func testInvalidValuesAndClockRecovery() {
        let sample = StudioGamepadSnapshot(index: 1, name: "Pad", connected: true, buttons: [.nan, 2, -1], axes: [.infinity, -2, 2])
        XCTAssertEqual(sample.buttons, [0, 1, 0])
        XCTAssertEqual(sample.axes, [0, -1, 1])
        var gate = StudioGamepadDeliveryGate()
        XCTAssertFalse(gate.admit([sample], at: .nan))
        XCTAssertTrue(gate.admit([sample], at: 10))
        XCTAssertTrue(gate.admit([sample], at: 1))
    }
}
