// SPDX-License-Identifier: AGPL-3.0-or-later
import Foundation

/// One physical motor. Its short frames are assembled by the original Mac Studio renderers.
@objc(TihuluMacStudioHapticMixer)
final class StudioHapticMixer: NSObject {
    private struct Hit { let frame: HapticFrame; let start: Double }
    private var voices: [String: TouchHapticVoicing.Voice] = [:]
    private var order: [String] = []
    private var hits: [Hit] = []
    @objc func clear() { voices.removeAll(); order.removeAll(); hits.removeAll() }

    @objc(update:)
    func update(_ command: NSDictionary) {
        guard let owner = command["owner"] as? String, !owner.isEmpty, owner.count <= 160,
              let notes = command["notes"] as? [NSNumber], notes.count <= 32 else { return }
        if notes.isEmpty {
            voices.removeValue(forKey: owner); order.removeAll { $0 == owner }; return
        }
        guard let velocity = (command["velocity"] as? NSNumber)?.doubleValue,
              velocity.isFinite, (1...127).contains(velocity) else { return }
        let gain = (command["gain"] as? NSNumber)?.doubleValue ?? 1
        let pitches = notes.map(\.doubleValue)
        guard gain.isFinite, (0...1).contains(gain), pitches.allSatisfy({ $0.isFinite && (0...127).contains($0) }) else { return }
        let level = velocity / 127 * gain
        if command["kind"] as? String == "drum" {
            let now = ProcessInfo.processInfo.systemUptime
            for pitch in pitches {
                guard let drum = HapticPatternRenderer.drumFrame(midiNote:Int(pitch.rounded()),velocity:level) else { continue }
                if hits.count >= 16 { hits.removeFirst() }
                hits.append(Hit(frame:drum,start:now))
            }
        } else {
            guard voices[owner] != nil || voices.count < 64 else { return }
            if voices[owner] == nil { order.append(owner) }
            voices[owner] = .init(frequencies:pitches.map { 440 * pow(2, ($0 - 69) / 12) },gain:level)
        }
    }

    @objc(frameWithGain:)
    func frame(gain: Double) -> NSDictionary? {
        let now = ProcessInfo.processInfo.systemUptime
        hits.removeAll { now >= $0.start + $0.frame.durationMS / 1000 }
        var frames = hits.map { hit -> HapticFrame in
            var f = hit.frame
            let remaining = max(0, min(1, 1 - (now - hit.start) * 1000 / f.durationMS))
            f.level *= remaining
            f.durationMS = min(18, max(0.5, f.durationMS * remaining))
            return f
        }
        if let melody = TouchHapticVoicing.frame(order.compactMap { voices[$0] },durationMS:18) {
            frames.append(melody)
        }
        guard let mixed = DrumHapticMixer.mix(frames),
              case let .frame(f) = HapticActuationAdmission.prepare(mixed,masterLevel:gain) else { return nil }
        return ["level":f.level, "shape":[
            "BaseWaveform":["Type":"Gaussian","Amplitude":0,"DurationMS":f.durationMS],
            "Tones":f.tones.map { ["Type":"Sine","Amplitude":$0.amplitude,"DelayMS":0,
                                    "DurationMS":f.durationMS,"FrequencykHz":$0.frequencyHz / 1000] as [String:Any] }
        ] as [String:Any]] as NSDictionary
    }
}
