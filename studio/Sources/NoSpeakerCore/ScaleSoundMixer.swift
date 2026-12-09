import Foundation

/// A fixed eight-voice bridge from the control thread to one audio render thread.
/// Preparing a note allocates on the caller. The callback only tries the mailbox
/// lock; contention keeps the previous block's state without blocking or gaps.
/// Voice storage retired by the callback is reclaimed by the next control call.
public final class ScaleSoundMixer: @unchecked Sendable {
    public static let channels = 1...8
    public enum Failure: Error, Equatable { case invalidChannel }
    private final class PreparedVoice {
        var voice: ScaleSoundVoice
        init(patch: ScaleSoundPatch, frequency: Double, rate: Double, velocity: Double,
             recording: ScaleSoundSampleBuffer?) throws {
            voice = try ScaleSoundVoice(patch: patch, frequency: frequency, sampleRate: rate,
                                        velocity: velocity, recording: recording)
        }
    }
    private let lock = NSLock()
    private let sampleRate: Double
    private let smoothing: Double
    // Mailbox-only fields are always accessed under lock.
    private var pending = [PreparedVoice?](repeating: nil, count: 9)
    private var retired = [PreparedVoice?](repeating: nil, count: 9)
    private var actions = [UInt8](repeating: 0, count: 9)
    private var targetBend = 0.0, targetVolume = 1.0, targetExpression = 1.0, targetPan = 0.0
    // These fields belong exclusively to the single render callback.
    private var voices = [PreparedVoice?](repeating: nil, count: 9)
    private var bend = 0.0, gain = 0.34, gainTarget = 0.34, pan = 0.0, panTarget = 0.0

    public init(sampleRate: Double = 48_000) {
        self.sampleRate = sampleRate.isFinite && (1_000...384_000).contains(sampleRate) ? sampleRate : 48_000
        smoothing = 1 - exp(-1 / (0.005 * self.sampleRate))
    }

    public func start(channel: Int, patch: ScaleSoundPatch, frequency: Double,
                      velocity: Double = 100.0 / 127, recording: ScaleSoundSampleBuffer? = nil) throws {
        guard Self.channels.contains(channel) else { throw Failure.invalidChannel }
        let prepared = try PreparedVoice(patch: patch, frequency: frequency, rate: sampleRate,
                                         velocity: velocity, recording: recording)
        lock.lock()
        retired[channel] = nil
        pending[channel] = prepared
        actions[channel] = 1
        lock.unlock()
    }

    public func release(channel: Int) {
        guard Self.channels.contains(channel) else { return }
        lock.lock()
        if actions[channel] == 1 { pending[channel]?.voice.release() }
        else if actions[channel] != 3 { actions[channel] = 2 }
        retired[channel] = nil
        lock.unlock()
    }

    public func silenceAll() {
        lock.lock()
        for channel in Self.channels {
            pending[channel] = nil
            retired[channel] = nil
            actions[channel] = 3
        }
        lock.unlock()
    }

    public func expression(bend: Double? = nil, volume: Double? = nil,
                           expression: Double? = nil, pan: Double? = nil) {
        lock.lock()
        if let bend, bend.isFinite { targetBend = min(2, max(-2, bend)) }
        if let volume, volume.isFinite { targetVolume = min(1, max(0, volume)) }
        if let expression, expression.isFinite { targetExpression = min(1, max(0, expression)) }
        if let pan, pan.isFinite { targetPan = min(1, max(-1, pan)) }
        lock.unlock()
    }

    /// Buffers must have equal frame counts. Call only from one render thread.
    /// Returns whether any sample is nonzero, suitable for a source-node flag.
    @discardableResult
    public func render(left: UnsafeMutableBufferPointer<Float>, right: UnsafeMutableBufferPointer<Float>) -> Bool {
        if lock.try() {
            let changedBend = bend != targetBend
            bend = targetBend
            gainTarget = 0.34 * targetVolume * targetExpression
            panTarget = targetPan
            for channel in Self.channels {
                switch actions[channel] {
                case 1:
                    // The producer has cleared this retirement slot before
                    // posting the replacement, so no voice is freed here.
                    retired[channel] = voices[channel]
                    voices[channel] = pending[channel]
                    pending[channel] = nil
                    voices[channel]?.voice.setBend(semitones: bend)
                case 2: voices[channel]?.voice.release()
                case 3: voices[channel]?.voice.silence()
                default: break
                }
                if changedBend && actions[channel] != 1 { voices[channel]?.voice.setBend(semitones: bend) }
                actions[channel] = 0
            }
            lock.unlock()
        }
        var audible = false
        for frame in 0..<min(left.count, right.count) {
            var value = 0.0
            for channel in Self.channels { value += Double(voices[channel]?.voice.nextSample() ?? 0) }
            gain += (gainTarget - gain) * smoothing
            pan += (panTarget - pan) * smoothing
            value = Self.limit(value * gain)
            let l = Float(value * (pan > 0 ? 1 - pan : 1))
            let r = Float(value * (pan < 0 ? 1 + pan : 1))
            left[frame] = l
            right[frame] = r
            audible = audible || l != 0 || r != 0
        }
        return audible
    }

    private static func limit(_ value: Double) -> Double {
        let magnitude = abs(value)
        guard magnitude > 0.8 else { return value }
        let limited = 1 - 0.2 / (1 + 5 * (magnitude - 0.8))
        return value < 0 ? -limited : limited
    }
}
