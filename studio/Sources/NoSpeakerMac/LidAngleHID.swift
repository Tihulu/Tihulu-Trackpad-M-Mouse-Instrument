#if os(macOS)
import Foundation
import IOKit.hid

/// Read-only access to the Apple HID collection with the known lid-angle report layout.
public enum LidAngleHID {
    static var deviceMatching: [String: Int] {
        [kIOHIDVendorIDKey: 0x05ac, kIOHIDProductIDKey: 0x8104,
         kIOHIDDeviceUsagePageKey: 0x20, kIOHIDDeviceUsageKey: 0x8a]
    }

    public static func devices() -> [IOHIDDevice] {
        // Matching enumerates devices without opening them. Apple motion sensors
        // can share the VID/PID on vendor page 0xff00 and have no angle report.
        let manager = IOHIDManagerCreate(kCFAllocatorDefault, 0)
        IOHIDManagerSetDeviceMatching(manager, deviceMatching as CFDictionary)
        let devices = IOHIDManagerCopyDevices(manager) as? Set<IOHIDDevice> ?? []
        return devices.filter { IOHIDDeviceConformsTo($0, 0x20, 0x8a) }
    }

    public enum Sample: Equatable {
        case angle(Int)
        case failed(IOReturn)
        case invalidLength(Int)
        case outsideRange(Int)

        public var description: String {
            switch self {
            case .angle: return "Read a valid angle from feature report 1"
            case .failed(let result): return "Could not read feature report 1 · " + LidAngleHID.errorDescription(result)
            case .invalidLength(let count): return "Unexpected angle report length (\(count) bytes)"
            case .outsideRange(let degrees): return "Reported angle is outside the playable range of 5–175° (\(degrees)°)"
            }
        }
    }

    public static func errorDescription(_ result: IOReturn) -> String {
        switch result {
        case kIOReturnUnsupported: return "the device does not support this operation"
        case kIOReturnNotPermitted, kIOReturnNotPrivileged: return "macOS denied access"
        case kIOReturnExclusiveAccess: return "another client has exclusive access"
        case kIOReturnNoDevice: return "the device is unavailable"
        default: return String(format: "I/O error 0x%08X", UInt32(bitPattern: result))
        }
    }

    public static func read(from device: IOHIDDevice) -> Sample {
        var bytes = [UInt8](repeating: 0, count: 8)
        var length = CFIndex(bytes.count)
        let result = IOHIDDeviceGetReport(device, kIOHIDReportTypeFeature, 1, &bytes, &length)
        return decode(result: result, bytes: bytes, length: length)
    }

    static func decode(result: IOReturn, bytes: [UInt8], length: Int) -> Sample {
        guard result == kIOReturnSuccess else { return .failed(result) }
        guard length >= 3, length <= bytes.count else { return .invalidLength(length) }
        let degrees = Int(bytes[1]) | (Int(bytes[2]) << 8)
        return (5...175).contains(degrees) ? .angle(degrees) : .outsideRange(degrees)
    }
}
#endif
