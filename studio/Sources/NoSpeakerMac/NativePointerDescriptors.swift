#if os(macOS)
import Foundation
import IOKit.hid

/// Reports advertised HID elements without opening devices, subscribing to
/// input, requesting permission or reading names and persistent identifiers.
public enum NativePointerDescriptors {
    typealias UsagePair = (page: UInt32, usage: UInt32)

    public struct Snapshot: Encodable, Sendable {
        public struct Device: Encodable, Sendable {
            public let usage: String
            public let primaryButton: String
        }

        public let status: String
        public let matchedDeviceCount: Int
        public let descriptors: [Device]
        public let observation = "descriptorOnly"
    }

    private static let mouse = (page: UInt32(kHIDPage_GenericDesktop), usage: UInt32(kHIDUsage_GD_Mouse))
    private static let touchpad = (page: UInt32(kHIDPage_Digitizer), usage: UInt32(kHIDUsage_Dig_TouchPad))
    private static let deviceLimit = 32
    private static let usagePairLimit = 32
    private static let elementLimit = 256

    public static func snapshot() -> Snapshot {
        let manager = IOHIDManagerCreate(kCFAllocatorDefault, IOOptionBits(kIOHIDOptionsTypeNone))
        let criteria = [mouse, touchpad].map {
            [kIOHIDDeviceUsagePageKey as String: $0.page, kIOHIDDeviceUsageKey as String: $0.usage]
        }
        IOHIDManagerSetDeviceMatchingMultiple(manager, criteria as CFArray)
        guard let devices = IOHIDManagerCopyDevices(manager) as? Set<IOHIDDevice> else {
            return .init(status: "unavailable", matchedDeviceCount: 0, descriptors: [])
        }
        if devices.count > deviceLimit {
            return .init(status: "deviceLimitExceeded", matchedDeviceCount: devices.count, descriptors: [])
        }
        let rows = devices.map { device in
            let usage = describeUsage(
                mouseConformance: IOHIDDeviceConformsTo(device, mouse.page, mouse.usage),
                touchpadConformance: IOHIDDeviceConformsTo(device, touchpad.page, touchpad.usage),
                advertised: advertisedUsages(on: device)
            )
            return Snapshot.Device(usage: usage, primaryButton: primaryButton(on: device))
        }.sorted { ($0.usage, $0.primaryButton) < ($1.usage, $1.primaryButton) }
        return .init(status: "enumerated", matchedDeviceCount: devices.count, descriptors: rows)
    }

    static func describeUsage(mouseConformance: Bool, touchpadConformance: Bool,
                              advertised: [UsagePair]) -> String {
        let hasMouse = mouseConformance || advertised.contains { $0 == mouse }
        let hasTouchpad = touchpadConformance || advertised.contains { $0 == touchpad }
        return switch (hasMouse, hasTouchpad) {
        case (true, true): "mouseAndTouchpad"
        case (true, false): "mouse"
        case (false, true): "touchpad"
        case (false, false): "unconfirmed"
        }
    }

    static func usagePair(page: Any?, usage: Any?) -> UsagePair? {
        guard let page = page as? NSNumber, CFGetTypeID(page) == CFNumberGetTypeID(),
              let usage = usage as? NSNumber, CFGetTypeID(usage) == CFNumberGetTypeID(),
              let pageValue = UInt32(exactly: page.doubleValue),
              let usageValue = UInt32(exactly: usage.doubleValue) else { return nil }
        return (pageValue, usageValue)
    }

    private static func advertisedUsages(on device: IOHIDDevice) -> [UsagePair] {
        var advertised: [UsagePair] = []
        if let pairs = IOHIDDeviceGetProperty(device, kIOHIDDeviceUsagePairsKey as CFString) as? NSArray,
           pairs.count <= usagePairLimit {
            advertised = pairs.compactMap { entry in
                guard let pair = entry as? NSDictionary else { return nil }
                return usagePair(page: pair[kIOHIDDeviceUsagePageKey], usage: pair[kIOHIDDeviceUsageKey])
            }
        }
        if let primary = usagePair(
            page: IOHIDDeviceGetProperty(device, kIOHIDPrimaryUsagePageKey as CFString),
            usage: IOHIDDeviceGetProperty(device, kIOHIDPrimaryUsageKey as CFString)
        ) {
            advertised.append(primary)
        }
        return advertised
    }

    private static func primaryButton(on device: IOHIDDevice) -> String {
        guard let elements = IOHIDDeviceCopyMatchingElements(device, nil, IOOptionBits(kIOHIDOptionsTypeNone)) else {
            return "unavailable"
        }
        guard CFArrayGetCount(elements) <= elementLimit else { return "elementLimitExceeded" }
        guard let typed = elements as? [IOHIDElement] else { return "unavailable" }
        let declared = typed.contains {
            IOHIDElementGetUsagePage($0) == UInt32(kHIDPage_Button) &&
            IOHIDElementGetUsage($0) == 1 && IOHIDElementGetType($0) == kIOHIDElementTypeInput_Button
        }
        return declared ? "declared" : "notDeclared"
    }
}
#endif
