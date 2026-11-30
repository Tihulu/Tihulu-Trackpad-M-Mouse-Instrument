#if os(macOS)
import Foundation
import Testing
@testable import NoSpeakerMac

@Test func pointerDescriptorUsesAdvertisedMouseAndTouchpadWhenConformanceIsUnavailable() {
    let mouse: NativePointerDescriptors.UsagePair = (1, 2)
    let touchpad: NativePointerDescriptors.UsagePair = (13, 5)
    #expect(NativePointerDescriptors.describeUsage(
        mouseConformance: false, touchpadConformance: false, advertised: [mouse, touchpad]
    ) == "mouseAndTouchpad")
    #expect(NativePointerDescriptors.describeUsage(
        mouseConformance: false, touchpadConformance: false, advertised: [touchpad]
    ) == "touchpad")
    #expect(NativePointerDescriptors.describeUsage(
        mouseConformance: true, touchpadConformance: false, advertised: []
    ) == "mouse")
    #expect(NativePointerDescriptors.describeUsage(
        mouseConformance: false, touchpadConformance: false, advertised: [(1, 5), (13, 2)]
    ) == "unconfirmed")
}

@Test func pointerDescriptorRejectsMalformedUsageMetadata() {
    let pair = NativePointerDescriptors.usagePair(page: NSNumber(value: 13), usage: NSNumber(value: 5))
    #expect(pair?.page == 13 && pair?.usage == 5)
    #expect(NativePointerDescriptors.usagePair(page: true, usage: 2) == nil)
    #expect(NativePointerDescriptors.usagePair(page: 1.25, usage: 2) == nil)
    #expect(NativePointerDescriptors.usagePair(page: 1, usage: -1) == nil)
    #expect(NativePointerDescriptors.usagePair(page: 1, usage: nil) == nil)
}
#endif
