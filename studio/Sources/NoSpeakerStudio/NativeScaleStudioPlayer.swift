#if os(macOS)
import AVFoundation
import Foundation
import SwiftUI
import NoSpeakerCore
import NoSpeakerMac

/// Offline file conversion shared by production and Mac codec tests. It never
/// creates an audio engine, opens a device, or substitutes synthesized audio.
enum ScaleStudioSampleLoader {
    enum Failure: LocalizedError {
        case recordingUnavailable
        var errorDescription: String? { "The recorded Kanun bank could not be loaded. Choose another sound or reopen the app." }
    }

    static func load(bank: String, directory: URL) throws -> [ScaleSoundSampleBuffer] {
        let references = ScaleSoundBank.references(for: bank)
        guard !references.isEmpty else { throw Failure.recordingUnavailable }
        var decoded: [ScaleSoundSampleBuffer] = []
        do {
            for reference in references {
                let file = try AVAudioFile(forReading: directory.appendingPathComponent(reference.file),
                                           commonFormat: .pcmFormatFloat32, interleaved: false)
                guard file.length > 0, file.length <= AVAudioFramePosition(UInt32.max),
                      let buffer = AVAudioPCMBuffer(pcmFormat: file.processingFormat,
                                                   frameCapacity: AVAudioFrameCount(file.length)) else {
                    throw Failure.recordingUnavailable
                }
                try file.read(into: buffer)
                let count = Int(buffer.frameLength), channels = Int(buffer.format.channelCount)
                guard count > 0, channels > 0, let data = buffer.floatChannelData else { throw Failure.recordingUnavailable }
                var mono = [Float](repeating: 0, count: count)
                for channel in 0..<channels {
                    for frame in 0..<count { mono[frame] += data[channel][frame] / Float(channels) }
                }
                guard let sample = ScaleSoundSampleBuffer(frames: mono, sampleRate: buffer.format.sampleRate,
                                                          midi: reference.midi) else { throw Failure.recordingUnavailable }
                decoded.append(sample)
            }
        } catch { throw Failure.recordingUnavailable }
        return decoded
    }
}

/// Audio and sample decoding stay dormant until an explicit note-on. The source
/// callback captures only a bounded, thread-safe renderer, never this MainActor.
@MainActor
private final class ScaleStudioTone {
    private var engine: AVAudioEngine?
    private let mixer = ScaleSoundMixer()
    private var selectedID = ScaleSoundBank.defaultID
    private var samples: [String: [ScaleSoundSampleBuffer]] = [:]
    private let sampleRate = 48_000.0

    func select(_ id: String) { if ScaleSoundBank.patch(id: id) != nil { selectedID = id } }

    func play(_ channel: Int, _ frequency: Double) throws {
        guard let patch = ScaleSoundBank.patch(id: selectedID) else { throw CocoaError(.featureUnsupported) }
        var recording: ScaleSoundSampleBuffer?
        if let bank = patch.sampleBank {
            let available = try load(bank)
            let midi = 69 + 12 * log2(frequency / 440)
            recording = available.min { abs($0.midi - midi) < abs($1.midi - midi) }
            guard recording != nil else { throw ScaleStudioSampleLoader.Failure.recordingUnavailable }
        }
        if engine == nil {
            guard let format = AVAudioFormat(standardFormatWithSampleRate: sampleRate, channels: 2) else {
                throw CocoaError(.featureUnsupported)
            }
            let renderer = mixer
            let source = AVAudioSourceNode(format: format) { @Sendable isSilence, _, count, list in
                let buffers = UnsafeMutableAudioBufferListPointer(list)
                guard buffers.count == 2,
                      let left = buffers[0].mData?.assumingMemoryBound(to: Float.self),
                      let right = buffers[1].mData?.assumingMemoryBound(to: Float.self) else { return -50 }
                let audible = renderer.render(left: .init(start: left, count: Int(count)),
                                               right: .init(start: right, count: Int(count)))
                isSilence.pointee = ObjCBool(!audible)
                return 0
            }
            let new = AVAudioEngine()
            new.attach(source)
            new.connect(source, to: new.mainMixerNode, format: format)
            engine = new
        }
        try mixer.start(channel: channel, patch: patch, frequency: frequency, recording: recording)
        do { if let engine, !engine.isRunning { try engine.start() } }
        catch { mixer.silenceAll(); throw error }
    }

    private func load(_ bank: String) throws -> [ScaleSoundSampleBuffer] {
        if let cached = samples[bank] { return cached }
        guard let root = Bundle.main.resourceURL?.appendingPathComponent("scale-piano", isDirectory: true) else {
            throw ScaleStudioSampleLoader.Failure.recordingUnavailable
        }
        let decoded = try ScaleStudioSampleLoader.load(bank: bank, directory: root)
        samples[bank] = decoded
        return decoded
    }

    func mute(_ channel: Int) { mixer.release(channel: channel) }
    func suspend() { mixer.silenceAll(); engine?.pause() }
    func control(_ command: SensorCommand) {
        if command.destination.kind == .pitchBend {
            let offset = command.value - 8192
            mixer.expression(bend: 2 * Double(offset) / Double(offset < 0 ? 8192 : 8191))
        } else if command.destination.kind == .controlChange {
            switch command.destination.number {
            case 7: mixer.expression(volume: Double(command.value) / 127)
            case 11: mixer.expression(expression: Double(command.value) / 127)
            case 10: mixer.expression(pan: command.value < 64 ? Double(command.value - 64) / 64 : Double(command.value - 64) / 63)
            default: break
            }
        }
    }
}

enum ScaleStudioOutput: String, CaseIterable {
    case sound = "Mac sound"
    case midi = "MIDI output"
    case both = "Mac sound + MIDI"
    var playsSound: Bool { self != .midi }
    var sendsMIDI: Bool { self != .sound }
}

@MainActor
final class NativeScaleStudioPlayer: ObservableObject {
    static let portName = "Tihulu Scale Piano Out"
    // Channels 2...9 give each note an independent pitch bend. The percussion
    // channel is never touched; other instruments own entirely separate endpoints.
    static let channels = 1...8
    private struct Voice {
        let pitch: ScalePianoKeys.Pitch
        let output: ScaleStudioOutput
        let order: UInt64
    }
    @Published private(set) var current: ScalePianoKeys.Pitch?
    @Published private(set) var soundingKeys: Set<Int> = []
    @Published private(set) var sustain = false
    @Published private(set) var error: String?
    @Published private(set) var connected = false
    @Published private(set) var owner: UUID?
    @Published private(set) var panelSession = UUID()
    @Published private(set) var panelNoteRange: MIDIPanelNoteRange?
    @Published private(set) var soundID = ScaleSoundBank.defaultID
    private var gestures: Set<UUID> = []
    private var pressed: [UUID: Int] = [:]
    private var voices: [Int: Voice] = [:]
    private var nextOrder: UInt64 = 0
    private let localPlay: (Int, Double) throws -> Void
    private let localMute: (Int) -> Void
    private let localSuspend: () -> Void
    private let localControl: (SensorCommand) -> Void
    private let localSelectSound: (String) -> Void
    private let openPort: () throws -> Void
    private let send: ([UInt8]) -> Bool
    private let closePort: () -> Void
    private var panelControls = MIDIPanelControlState()
    private var wheel = 8192
    private var wheelLimits = 0...16383
    // Note Off leaves the receiver's release envelope alive. Keep its bend
    // until this member is actually needed again or the bridge is closed.
    private var released: [(channel: Int, bend: Int)] = []
    private let preferences: UserDefaults?
    private static let rangeKey = "TIHULU.scaleManual.noteRange.v1"
    private static let soundKey = "TIHULU.scaleManual.sound.v1"

    convenience init() {
        let tone = ScaleStudioTone()
        let midi = NativeStudioMIDIBridge(outputName: Self.portName)
        self.init(localPlay: tone.play, localMute: tone.mute, localSuspend: tone.suspend,
                  openPort: midi.openOutputOnly, send: midi.sendOutput, closePort: midi.close,
                  localControl: tone.control, preferences: .standard, localSelectSound: tone.select)
    }

    init(localPlay: @escaping (Int, Double) throws -> Void, localMute: @escaping (Int) -> Void,
         localSuspend: @escaping () -> Void, openPort: @escaping () throws -> Void,
         send: @escaping ([UInt8]) -> Bool, closePort: @escaping () -> Void,
         localControl: @escaping (SensorCommand) -> Void = { _ in }, preferences: UserDefaults? = nil,
         localSelectSound: @escaping (String) -> Void = { _ in }) {
        self.localPlay = localPlay
        self.localMute = localMute
        self.localSuspend = localSuspend
        self.openPort = openPort
        self.send = send
        self.closePort = closePort
        self.localControl = localControl
        self.localSelectSound = localSelectSound
        self.preferences = preferences
        if let data = preferences?.data(forKey: Self.rangeKey) {
            panelNoteRange = try? JSONDecoder().decode(MIDIPanelNoteRange.self, from: data)
        }
        if let saved = preferences?.string(forKey: Self.soundKey), ScaleSoundBank.patch(id: saved) != nil { soundID = saved }
        localSelectSound(soundID)
    }

    /// Local sound IDs do not change tuning, the receiving instrument's MIDI
    /// program, or another window's active manual. Retire held notes first.
    @discardableResult
    func selectSound(_ id: String, owner view: UUID, session: UUID) -> Bool {
        guard panelSession == session, ScaleSoundBank.patch(id: id) != nil, claim(view) else { return false }
        if id == soundID { return true }
        releaseKeys()
        guard panelSession == session, owner == view else { return false }
        localSelectSound(id)
        soundID = id
        preferences?.set(id, forKey: Self.soundKey)
        error = nil
        return true
    }

    private func claim(_ view: UUID) -> Bool {
        guard owner != view else { return true }
        guard gestures.isEmpty, voices.isEmpty, !panelControls.hasPanelClaims else { return false }
        _ = panelControls.receive(.init(.init(.sustain), value: 0))
        sustain = false
        owner = view
        return true
    }

    @discardableResult
    func connect(_ view: UUID) -> Bool {
        guard claim(view) else { return false }
        if connected { return true }
        do { try openPort() }
        catch let openError { error = openError.localizedDescription; return false }
        connected = true
        error = nil
        return true
    }

    private func prepareChannel(_ channel: Int, pitch: ScalePianoKeys.Pitch) -> Bool {
        // On every assignment, a recently connected receiver also sees the bend range.
        let cc = UInt8(0xb0 | channel)
        for (number, value): (UInt8, UInt8) in [(101, 0), (100, 0), (6, 2), (38, 0), (101, 127), (100, 127)] {
            if !send([cc, number, value]) { return false }
        }
        let bend = combinedBend(pitch)
        guard send([UInt8(0xe0 | channel), UInt8(bend & 127), UInt8(bend >> 7)]) else { return false }
        for command in panelControls.current where command.destination.kind == .controlChange {
            if !send([UInt8(0xb0 | channel), UInt8(command.destination.number), UInt8(command.value)]) { return false }
        }
        return true
    }

    func begin(_ view: UUID, gesture id: UUID, pitch: ScalePianoKeys.Pitch?, output: ScaleStudioOutput) {
        guard claim(view), gestures.insert(id).inserted else { return }
        error = nil
        move(view, gesture: id, pitch: pitch, output: output)
    }

    func move(_ view: UUID, gesture id: UUID, pitch: ScalePianoKeys.Pitch?, output: ScaleStudioOutput) {
        guard owner == view, gestures.contains(id) else { return }
        let previous = pressed[id].flatMap { voices[$0]?.pitch }
        guard previous != pitch, lift(id), let pitch, accepts(pitch) else { return }
        var available = Self.channels.first { voices[$0] == nil }
        if available == nil {
            // A pedal tail can yield to a new attack; a finger still holding its key cannot.
            available = voices.filter { !pressed.values.contains($0.key) }
                .min { $0.value.order < $1.value.order }?.key
            if let channel = available, !releaseVoice(channel) { return }
        }
        guard var channel = available else {
            error = "Eight keys are held. Release a key to play another note."
            return
        }
        if output.sendsMIDI && !connect(view) { gestures.remove(id); return }
        if output.sendsMIDI {
            guard updateWheel(output: output, adding: pitch) else { return }
            let target = combinedBend(pitch)
            if let matching = released.first(where: { $0.bend == target }) {
                channel = matching.channel
            } else if let unused = Self.channels.first(where: { member in
                voices[member] == nil && !released.contains(where: { $0.channel == member })
            }) {
                channel = unused
            } else if let oldest = released.first {
                channel = oldest.channel
            }
        }
        if output.playsSound {
            do { try localPlay(channel, pitch.frequency) }
            catch let audioError {
                localMute(channel)
                gestures.remove(id)
                error = audioError.localizedDescription
                return
            }
        }
        if output.sendsMIDI {
            guard prepareChannel(channel, pitch: pitch),
                  send([UInt8(0x90 | channel), pitch.anchor, 100]) else { failedMIDI(); return }
        }
        released.removeAll { $0.channel == channel }
        nextOrder &+= 1
        voices[channel] = Voice(pitch: pitch, output: output, order: nextOrder)
        pressed[id] = channel
        error = nil
        publish()
    }

    func end(_ view: UUID, gesture id: UUID) {
        guard owner == view, gestures.remove(id) != nil else { return }
        _ = lift(id)
    }

    func setSustain(_ enabled: Bool, owner view: UUID) {
        guard claim(view) else { return }
        _ = panelControls.receive(.init(.init(.sustain), value: enabled ? 127 : 0))
        updateSustain()
    }

    private func updateSustain() {
        sustain = panelControls.value(.init(.sustain)) >= 64
        if !sustain {
            for channel in Self.channels where voices[channel] != nil && !pressed.values.contains(channel) {
                if !releaseVoice(channel) { return }
            }
        }
    }

    func leave(_ view: UUID) { if owner == view { stopAll() } }

    /// Switching to a neighbouring instrument releases this manual's keys but keeps its DAW source online.
    func releaseInput(_ view: UUID) {
        guard owner == view else { return }
        releaseKeys()
    }

    private func releaseKeys() {
        gestures.removeAll()
        pressed.removeAll()
        for channel in Self.channels where voices[channel] != nil {
            if !releaseVoice(channel) { break }
        }
        localSuspend()
        _ = panelControls.receive(.init(.init(.sustain), value: 0))
        sustain = panelControls.value(.init(.sustain)) >= 64
    }

    func stopAll() {
        releaseKeys()
        panelControls = MIDIPanelControlState()
        resetWheel()
        resetLocalControls()
        sustain = false
        if connected { closePort() }
        connected = false
        owner = nil
        error = nil
        panelSession = UUID()
    }

    func accepts(_ pitch: ScalePianoKeys.Pitch) -> Bool {
        panelNoteRange?.contains(Double(pitch.anchor) + pitch.cents / 100) ?? true
    }

    func panelAvailable(for view: UUID) -> Bool {
        owner == nil || owner == view || (gestures.isEmpty && voices.isEmpty && !panelControls.hasPanelClaims)
    }

    private func resetWheel() {
        wheel = 8192
        wheelLimits = 0...16383
        released.removeAll()
    }

    private func combinedBend(_ pitch: ScalePianoKeys.Pitch) -> Int {
        if wheel == 8192 { return pitch.bend }
        return MIDIPitchBend.value(for: pitch.cents / 200 + MIDIPitchBend.displacement(for: wheel))
    }

    // A ±2-semitone receiver must fit both tuning and the player's wheel.
    // Limit one shared interval, not each chord member separately. Keep the
    // limit until center so lifting a key cannot pull the remaining notes.
    private func updateWheel(output: ScaleStudioOutput, adding pitch: ScalePianoKeys.Pitch? = nil) -> Bool {
        let target = SensorDestination(.pitchBend)
        let raw = panelControls.value(target)
        if raw == 8192 || !output.sendsMIDI || (raw < 8192 && wheel > 8192) || (raw > 8192 && wheel < 8192) {
            wheelLimits = 0...16383
        }
        if output.sendsMIDI && raw != 8192 {
            var low = wheelLimits.lowerBound, high = wheelLimits.upperBound
            func include(_ voice: ScalePianoKeys.Pitch) {
                let fraction = voice.cents / 200
                low = max(low, MIDIPitchBend.value(for: -1 - fraction))
                high = min(high, MIDIPitchBend.value(for: 1 - fraction))
            }
            for voice in voices.values where voice.output.sendsMIDI { include(voice.pitch) }
            if let pitch { include(pitch) }
            wheelLimits = low...high
        }
        let next = max(wheelLimits.lowerBound, min(wheelLimits.upperBound, raw))
        guard next != wheel else { return true }
        wheel = next
        if output.playsSound { localControl(.init(target, value: wheel)) }
        if output.sendsMIDI && connected {
            for channel in Self.channels {
                // The manual can also serve as a controller before any notes.
                // A newly admitted key receives its bend in prepareChannel.
                let bend: Int
                if let voice = voices[channel], voice.output.sendsMIDI {
                    bend = combinedBend(voice.pitch)
                } else {
                    guard pitch == nil, !released.contains(where: { $0.channel == channel }) else { continue }
                    bend = wheel
                }
                guard send([UInt8(0xe0 | channel), UInt8(bend & 127), UInt8(bend >> 7)]) else {
                    failedMIDI()
                    return false
                }
            }
        }
        return true
    }

    private static func localControlAvailable(_ destination: SensorDestination) -> Bool {
        destination.kind == .pitchBend || destination.kind == .sustain ||
            destination.kind == .controlChange && [7,10,11].contains(destination.number)
    }

    @discardableResult
    func sendPanel(_ command: SensorCommand, owner panel: UUID, view: UUID, session: UUID,
                   output: ScaleStudioOutput, release: Bool = false) -> Bool {
        guard panelSession == session, command.destination.channel == 0,
              MIDIPanelControlState.admits(command),
              output.sendsMIDI || Self.localControlAvailable(command.destination) else { return false }
        if release { guard owner == view else { return false } }
        else {
            guard claim(view) else { return false }
            if output.sendsMIDI && !connect(view) { return false }
        }
        guard let changed = panelControls.receive(command, owner: panel, release: release) else { return true }
        return applyPanel(changed, output: output)
    }

    func releasePanel(_ panel: UUID, view: UUID, session: UUID, output: ScaleStudioOutput) {
        guard panelSession == session, owner == view else { return }
        for command in panelControls.release(panel) {
            if !applyPanel(command, output: output) { break }
        }
    }

    private func applyPanel(_ command: SensorCommand, output: ScaleStudioOutput) -> Bool {
        if command.destination.kind == .sustain {
            // Hold member-note lifetimes locally. Sending a channel pedal as
            // well would let released notes follow a reused member's tuning.
            let session = panelSession
            updateSustain()
            return panelSession == session
        }
        if command.destination.kind == .pitchBend { return updateWheel(output: output) }
        if output.playsSound { localControl(command) }
        if output.sendsMIDI && connected {
            for channel in Self.channels {
                let bytes = [UInt8(0xb0 | channel), UInt8(command.destination.number), UInt8(command.value)]
                guard send(bytes) else { failedMIDI(); return false }
            }
        }
        return true
    }

    @discardableResult
    func setPanelRange(_ range: MIDIPanelNoteRange?, view: UUID, session: UUID) -> Bool {
        guard panelSession == session, claim(view) else { return false }
        if panelNoteRange == range { return true }
        releaseKeys()
        guard panelSession == session, owner == view else { return false }
        panelNoteRange = range
        if let range, let data = try? JSONEncoder().encode(range) { preferences?.set(data, forKey: Self.rangeKey) }
        else { preferences?.removeObject(forKey: Self.rangeKey) }
        return true
    }

    private func resetLocalControls() {
        for target in [SensorDestination(.pitchBend), .init(.controlChange, number: 7),
                       .init(.controlChange, number: 10), .init(.controlChange, number: 11)] {
            localControl(.init(target, value: MIDIPanelControlState.rest(target)))
        }
    }

    private func publish() {
        current = voices.values.max { $0.order < $1.order }?.pitch
        soundingKeys = Set(voices.values.map { $0.pitch.input })
    }

    private func lift(_ id: UUID) -> Bool {
        guard let channel = pressed.removeValue(forKey: id), !sustain else { return true }
        return releaseVoice(channel)
    }

    private func releaseVoice(_ channel: Int) -> Bool {
        guard let voice = voices.removeValue(forKey: channel) else { return true }
        localMute(channel)
        if voice.output.sendsMIDI {
            guard send([UInt8(0x80 | channel), voice.pitch.anchor, 0]) else { failedMIDI(); return false }
            released.append((channel, combinedBend(voice.pitch)))
        }
        publish()
        return true
    }

    private func failedMIDI() {
        // The bridge retains unconfirmed releases on this isolated port and
        // retries them before a new owner can reopen it.
        localSuspend()
        closePort()
        connected = false
        gestures.removeAll()
        pressed.removeAll()
        voices.removeAll()
        sustain = false
        panelControls = MIDIPanelControlState()
        resetWheel()
        resetLocalControls()
        panelSession = UUID()
        publish()
        error = "MIDI delivery failed. Reconnect Scale Piano and check the receiving instrument."
    }
}
#endif
