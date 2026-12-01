#if os(macOS)
import Foundation
import IOKit.hid
import NoSpeakerCore
import NoSpeakerMac

/// Optional, read-only MacBook lid-angle HID adapter. It is NOT a standard
/// Apple API and is enabled only by explicit user action. No persistent raw HID
/// report logging, no vendor-specific report writes, no polling on startup.
///
/// The device signature used here (Apple 0x05AC / 0x8104, HID sensor usage page
/// 0x20, usage 0x8A, feature report 1) was documented by the open-source
/// LidAngleSensor project by Sam Gold (Apache-2.0); see attribution docs.
@MainActor
final class MacBookHingeAngleSource {
    private let noOptions = IOOptionBits(kIOHIDOptionsTypeNone)
    private var device: IOHIDDevice?
    private var timer: Timer?
    private(set) var status = "Not detected"
    var onAngle: ((Double,Double) -> Void)?
    var onLoss: ((String) -> Void)?
    private var lastValidSample: TimeInterval = 0
    private var readDiagnostic = "No report read"
    private var pollGeneration: UInt64 = 0

    func start() -> Bool {
        stop()
        readDiagnostic = "No report read"
        let devices = LidAngleHID.devices()
        guard !devices.isEmpty else {
            status = "This Mac exposes no compatible lid-angle sensor. Use the Tilt simulator to control the same mapping."
            return false
        }
        for candidate in devices {
            let result = IOHIDDeviceOpen(candidate, noOptions)
            guard result == kIOReturnSuccess else {
                readDiagnostic = "Could not open the angle sensor · " + LidAngleHID.errorDescription(result)
                continue
            }
            let receipt = ProcessInfo.processInfo.systemUptime
            if let firstAngle = readAngle(from: candidate) {
                guard PhysicalPatchRuntime.admitsPhysicalReceipt(receipt,now:ProcessInfo.processInfo.systemUptime) else {
                    readDiagnostic = "The angle reading arrived too late to play safely"
                    IOHIDDeviceClose(candidate, noOptions)
                    continue
                }
                self.device = candidate
                status = "Sensor found · " + readDiagnostic
                lastValidSample = receipt
                let generation = pollGeneration
                timer = Timer.scheduledTimer(withTimeInterval: 0.1, repeats: true) { [weak self] _ in
                    Task { @MainActor in
                        guard let self, self.pollGeneration == generation else { return }
                        self.poll()
                    }
                }
                onAngle?(firstAngle,receipt)
                return device != nil
            }
            IOHIDDeviceClose(candidate, noOptions)
        }

        status = readDiagnostic + ". Use the Tilt simulator until a valid reading is available."
        return false
    }

    private func readAngle(from candidate: IOHIDDevice) -> Double? {
        let sample = LidAngleHID.read(from: candidate)
        readDiagnostic = sample.description
        guard case .angle(let degrees) = sample else { return nil }
        return Double(degrees)
    }

    private func poll() {
        guard let device else { return }
        let receipt = ProcessInfo.processInfo.systemUptime
        let angle = readAngle(from:device)
        let now = ProcessInfo.processInfo.systemUptime
        // A successful but blocking read cannot renew an expired lease.
        if let angle,PhysicalPatchRuntime.admitsPhysicalReceipt(receipt,now:now),
           PhysicalPatchRuntime.admitsPhysicalReceipt(lastValidSample,now:now) {
            lastValidSample = receipt
            onAngle?(angle,receipt)
        } else if !PhysicalPatchRuntime.admitsPhysicalReceipt(lastValidSample,now:now) ||
                  !PhysicalPatchRuntime.admitsPhysicalReceipt(receipt,now:now) {
            let reason = "Lid signal lost · " + readDiagnostic
            stop()
            status = reason
            onLoss?(reason)
        }
    }

    func stop() {
        pollGeneration &+= 1
        timer?.invalidate()
        timer = nil
        if let device { IOHIDDeviceClose(device, noOptions) }
        device = nil
    }
}
#endif
