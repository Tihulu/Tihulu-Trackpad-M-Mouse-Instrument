#if os(macOS)
import IOKit.hid
import Testing
@testable import NoSpeakerMac

@Test func lidDiscoveryMatchesTheDeviceUsagePair() {
    // On Mac14,7 the accelerometer and gyro have the same VID/PID.
    // Element matching keys "Usage"/"UsagePage" do not restrict IOHID devices.
    #expect(LidAngleHID.deviceMatching == [
        kIOHIDVendorIDKey: 0x05ac, kIOHIDProductIDKey: 0x8104,
        kIOHIDDeviceUsagePageKey: 0x20, kIOHIDDeviceUsageKey: 0x8a
    ])
}

@Test func failedOrTruncatedLidReportsNeverProduceAnAngle() {
    let bytes: [UInt8] = [1, 120, 0, 0, 0, 0, 0, 0]
    // A failed call can leave a plausible buffer and the original capacity.
    #expect(LidAngleHID.decode(result: kIOReturnUnsupported, bytes: bytes, length: 8) == .failed(kIOReturnUnsupported))
    #expect(LidAngleHID.decode(result: kIOReturnNotPermitted, bytes: bytes, length: 8) == .failed(kIOReturnNotPermitted))
    #expect(LidAngleHID.errorDescription(kIOReturnUnsupported) != LidAngleHID.errorDescription(kIOReturnNotPermitted))
    #expect(LidAngleHID.decode(result: kIOReturnSuccess, bytes: bytes, length: 2) == .invalidLength(2))
    #expect(LidAngleHID.decode(result: kIOReturnSuccess, bytes: bytes, length: 9) == .invalidLength(9))
    #expect(LidAngleHID.decode(result: kIOReturnSuccess, bytes: bytes, length: 3) == .angle(120))
}

@Test func lidReadingPreservesPlayableRangeAndLittleEndianDegrees() {
    for angle in [5, 90, 175] {
        #expect(LidAngleHID.decode(result: kIOReturnSuccess, bytes: [1, UInt8(angle), 0], length: 3) == .angle(angle))
    }
    #expect(LidAngleHID.decode(result: kIOReturnSuccess, bytes: [1, 4, 0], length: 3) == .outsideRange(4))
    #expect(LidAngleHID.decode(result: kIOReturnSuccess, bytes: [1, 176, 0], length: 3) == .outsideRange(176))
    #expect(LidAngleHID.decode(result: kIOReturnSuccess, bytes: [1, 90, 1], length: 3) == .outsideRange(346))
}
#endif
