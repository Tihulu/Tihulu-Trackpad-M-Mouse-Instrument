#if os(macOS)
import AVFoundation
import Foundation
import SwiftUI
import NoSpeakerCore
import NoSpeakerMac

/// A bounded local instrument. Creating the view never opens audio or MIDI.
@MainActor
private final class ScaleStudioTone {
    private var engine: AVAudioEngine?
    private var voices: [Int: (AVAudioPlayerNode, AVAudioUnitVarispeed)] = [:]
    private let sampleRate = 48_000.0

    func play(_ channel: Int, _ frequency: Double) throws {
        guard let format = AVAudioFormat(standardFormatWithSampleRate: sampleRate, channels: 1) else {
            throw CocoaError(.featureUnsupported)
        }
        if engine == nil {
            let new = AVAudioEngine()
            for member in NativeScaleStudioPlayer.channels {
                let node = AVAudioPlayerNode(), speed = AVAudioUnitVarispeed()
                new.attach(node)
                new.attach(speed)
                new.connect(node, to: speed, format: format)
                new.connect(speed, to: new.mainMixerNode, format: format)
                voices[member] = (node, speed)
            }
            engine = new
        }
        guard let engine, let (node, speed) = voices[channel] else { throw CocoaError(.featureUnsupported) }
        if !engine.isRunning { try engine.start() }
        node.stop()
        // Loop a complete wave cycle and correct the fractional sample period
        // with varispeed, preserving the original scale frequency at any octave.
        let count = max(2, Int((sampleRate / frequency).rounded()))
        guard let buffer = AVAudioPCMBuffer(pcmFormat: format, frameCapacity: AVAudioFrameCount(count)),
              let samples = buffer.floatChannelData?[0] else { throw CocoaError(.featureUnsupported) }
        buffer.frameLength = AVAudioFrameCount(count)
        for index in 0..<count {
            let phase = 2 * Double.pi * Double(index) / Double(count)
            let overtone = frequency * 2 < sampleRate / 2 ? 0.025 * sin(2 * phase) : 0
            samples[index] = Float(0.095 * sin(phase) + overtone)
        }
        speed.rate = Float(frequency * Double(count) / sampleRate)
        node.scheduleBuffer(buffer, at: nil, options: .loops)
        node.play()
    }

    func mute(_ channel: Int) { voices[channel]?.0.stop() }
    func suspend() { for voice in voices.values { voice.0.stop() }; engine?.pause() }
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
    private var gestures: Set<UUID> = []
    private var pressed: [UUID: Int] = [:]
    private var voices: [Int: Voice] = [:]
    private var nextOrder: UInt64 = 0
    private let localPlay: (Int, Double) throws -> Void
    private let localMute: (Int) -> Void
    private let localSuspend: () -> Void
    private let openPort: () throws -> Void
    private let send: ([UInt8]) -> Bool
    private let closePort: () -> Void

    convenience init() {
        let tone = ScaleStudioTone()
        let midi = NativeStudioMIDIBridge(outputName: Self.portName)
        self.init(localPlay: tone.play, localMute: tone.mute, localSuspend: tone.suspend,
                  openPort: midi.openOutputOnly, send: midi.sendOutput, closePort: midi.close)
    }

    init(localPlay: @escaping (Int, Double) throws -> Void, localMute: @escaping (Int) -> Void,
         localSuspend: @escaping () -> Void, openPort: @escaping () throws -> Void,
         send: @escaping ([UInt8]) -> Bool, closePort: @escaping () -> Void) {
        self.localPlay = localPlay
        self.localMute = localMute
        self.localSuspend = localSuspend
        self.openPort = openPort
        self.send = send
        self.closePort = closePort
    }

    private func claim(_ view: UUID) -> Bool {
        guard owner != view else { return true }
        guard gestures.isEmpty, voices.isEmpty else { return false }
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
        return send([UInt8(0xe0 | channel), UInt8(pitch.bend & 127), UInt8(pitch.bend >> 7)])
    }

    func begin(_ view: UUID, gesture id: UUID, pitch: ScalePianoKeys.Pitch?, output: ScaleStudioOutput) {
        guard claim(view), gestures.insert(id).inserted else { return }
        error = nil
        move(view, gesture: id, pitch: pitch, output: output)
    }

    func move(_ view: UUID, gesture id: UUID, pitch: ScalePianoKeys.Pitch?, output: ScaleStudioOutput) {
        guard owner == view, gestures.contains(id) else { return }
        let previous = pressed[id].flatMap { voices[$0]?.pitch }
        guard previous != pitch, lift(id), let pitch else { return }
        var available = Self.channels.first { voices[$0] == nil }
        if available == nil {
            // A pedal tail can yield to a new attack; a finger still holding its key cannot.
            available = voices.filter { !pressed.values.contains($0.key) }
                .min { $0.value.order < $1.value.order }?.key
            if let channel = available, !releaseVoice(channel) { return }
        }
        guard let channel = available else {
            error = "Eight keys are held. Release a key to play another note."
            return
        }
        if output.sendsMIDI && !connect(view) { gestures.remove(id); return }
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
        sustain = enabled
        if !enabled {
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
        sustain = false
    }

    func stopAll() {
        releaseKeys()
        if connected { closePort() }
        connected = false
        owner = nil
        error = nil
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
            guard send([UInt8(0x80 | channel), voice.pitch.anchor, 0]),
                  send([UInt8(0xe0 | channel), 0, 64]) else { failedMIDI(); return false }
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
        publish()
        error = "MIDI delivery failed. Reconnect Scale Piano and check the receiving instrument."
    }
}
#endif
