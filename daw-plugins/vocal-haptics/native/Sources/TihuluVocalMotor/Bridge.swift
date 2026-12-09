import Foundation
import NoSpeakerCore
import NoSpeakerMac

// The plug-in's dedicated worker owns each retained driver for its entire life.
// Use Studio's admission, amplitude limits, hardware selection and cleanup.
private final class HardwareLease: @unchecked Sendable {
    static let shared = HardwareLease()
    private let lock = NSLock()
    private var held = false
    func acquire() -> Bool {
        lock.lock(); defer { lock.unlock() }
        guard !held else { return false }
        held = true
        return true
    }
    func release() {
        lock.lock(); defer { lock.unlock() }
        held = false
    }
}

@_cdecl("tihulu_vocal_motor_open")
public func openMotor(_ output: UnsafeMutablePointer<UnsafeMutableRawPointer?>?) -> Int32 {
    guard let output else { return 0 }
    output.pointee = nil
    guard HardwareLease.shared.acquire() else { return -1 }
    do {
        let driver = try HapticTrackpadDriver()
        try driver.open()
        output.pointee = Unmanaged.passRetained(driver).toOpaque()
        return 1
    } catch {
        HardwareLease.shared.release()
        return 0
    }
}

@_cdecl("tihulu_vocal_motor_frame")
public func frame(_ handle: UnsafeMutableRawPointer?, _ hz: Double, _ overtone: Double,
                  _ amount: Double, _ level: Double, _ duration: Double) -> Int32 {
    guard let handle, hz.isFinite, (98...3951).contains(hz),
          overtone.isFinite, (98...3951).contains(overtone),
          amount.isFinite, (0...0.45).contains(amount),
          level.isFinite, (0...0.7).contains(level),
          duration.isFinite, (1...35).contains(duration) else { return 0 }
    let driver = Unmanaged<HapticTrackpadDriver>.fromOpaque(handle).takeUnretainedValue()
    var tones = [HapticTone(frequencyHz: hz, amplitude: 1 - amount)]
    if amount > 0 { tones.append(.init(frequencyHz: overtone, amplitude: amount)) }
    do {
        try driver.play(.init(tones: tones, durationMS: duration, level: level))
        return 1
    } catch { return 0 }
}

@_cdecl("tihulu_vocal_motor_close")
public func closeMotor(_ handle: UnsafeMutableRawPointer?) {
    guard let handle else { return }
    Unmanaged<HapticTrackpadDriver>.fromOpaque(handle).takeRetainedValue().panicStop()
    HardwareLease.shared.release()
}
