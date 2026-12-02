#if os(macOS)
import CoreMIDI
import Foundation
import Testing
import NoSpeakerCore
@testable import NoSpeakerMac

@Test(.enabled(if: ProcessInfo.processInfo.environment["TIHULU_NATIVE_OBSERVER_FIXTURE"] == "1" &&
                   ProcessInfo.processInfo.environment["CI"] == "true"))
@MainActor func nativeFretlessReceiverKeepsSustainedPitchBetweenFingers() async throws {
    let bridge = MIDIHapticService(renderFrame: { _ in })
    try bridge.start(masterLevel: 0, inputHapticsEnabled: false)
    defer { bridge.stop() }
    let source = try NativeMIDIMonitor.resolve(name: "NoSpeaker Touch MIDI Out")
    let trace = PlaybackFixtureTrace(capacity: 256)
    var client = MIDIClientRef()
    try #require(makePlaybackFixtureClient(&client) == noErr && client != 0)
    defer { _ = MIDIClientDispose(client) }
    var port = MIDIPortRef()
    try #require(makePlaybackFixturePort(client, &port, trace: trace, allowBatch: true) == noErr && port != 0)
    defer { _ = MIDIPortDispose(port) }
    try #require(MIDIPortConnectSource(port, source, nil) == noErr)
    defer { _ = MIDIPortDisconnectSource(port, source) }

    let config = TouchInstrumentConfiguration(baseMIDINote: 60, fretless: true,
        pressureToExpression: false, localHapticSound: false, trackpadOutput: .midiInstrument)
    func finger(_ id: Int, x: Double, vibrato: Double) throws -> TouchPerformanceState {
        let contact = try #require(TouchSampleDomain.normalize(x: x, y: 0.5, pressure: 0.5))
        let pitch = 60 + 24 * contact.x
        return .init(contactID: id, surface: .trackpad, isTouching: true, isDown: true,
            x: contact.x, y: contact.y, pressure: contact.pressure, quantizedMIDI: Int(pitch.rounded()),
            continuousMIDI: pitch, velocity: 90, expression: 127, vibrato: vibrato)
    }

    bridge.beginKeyboardOutputAudit()
    bridge.sendTouchStates([try finger(1, x: 0, vibrato: 0.5), try finger(2, x: 1, vibrato: 0.75)],
        configuration: config, midiMode: .mpe, sustainNewVoices: true)
    // Lift finger one under the pedal, move finger two, introduce finger three.
    bridge.sendTouchStates([try finger(2, x: 0.5, vibrato: 0.75), try finger(3, x: 0.25, vibrato: 0.25)],
        configuration: config, midiMode: .mpe, sustainNewVoices: true)
    bridge.sendTouchStates([], configuration: config, midiMode: .mpe)
    bridge.releaseTouchSustain()
    // The single-touch public entry point must encode the same extreme values.
    for pitch in [60, 84] {
        bridge.sendTouch(continuousMIDI: Double(pitch), quantizedMIDI: pitch, velocity: 90,
                         isDown: true, fretless: true, rootMIDI: 60, channel: 8)
    }
    bridge.endTouchOutput()
    let audit = try #require(bridge.endKeyboardOutputAudit())
    try #require(audit.failed == 0 && audit.attempts > 0 && audit.attempts < 256)
    let deadline = ContinuousClock.now.advanced(by: .seconds(2))
    while trace.snapshot().count < audit.attempts && ContinuousClock.now < deadline {
        try await Task.sleep(for: .milliseconds(5))
    }
    let received = trace.snapshot().map { $0.word }
    try #require(received.count == audit.attempts)
    typealias Message = LegacyGateReleaseDebt.Message
    func messages(on channel: Int) -> [Message] {
        received.compactMap { word in
            let status = Int((word >> 16) & 255)
            guard status & 15 == channel else { return nil }
            return Message(status & 0xF0, Int((word >> 8) & 127), Int(word & 127))
        }
    }
    func bends(_ messages: [Message]) -> [Int] {
        messages.filter { $0.status == 0xE0 }.map { $0.data1 + 128 * $0.data2 }
    }
    for (channel, startBend, vibrato) in [(1, 0, 64), (2, 16383, 95), (3, 4096, 32)] {
        let events = messages(on: channel)
        let start = try #require(events.firstIndex(of: Message(0x90, 72, 90)))
        let lift = try #require(events.firstIndex(of: Message(0x80, 72, 0)))
        let pedalUp = try #require(events.firstIndex(of: Message(0xB0, 64, 0)))
        let onset = Array(events.prefix(start))
        #expect(onset.contains(Message(0xB0, 64, 127)) && onset.contains(Message(0xB0, 1, vibrato)))
        #expect(bends(onset) == [startBend])
        try #require(start < lift && lift < pedalUp)
        #expect(events.filter { $0.status == 0x90 || $0.status == 0x80 }.count == 2)
        #expect(bends(Array(events[lift..<pedalUp])).isEmpty)
        #expect(bends(events) == [startBend, 8192])
    }
    #expect(bends(messages(on: 8)) == [0, 16383, 8192])
    #expect(audit.channels == [2, 3, 4, 9])
}
#endif
