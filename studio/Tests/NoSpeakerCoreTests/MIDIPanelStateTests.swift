import Foundation
import Testing
@testable import NoSpeakerCore

@Test func midiPanelNoteLimitsRejectInvalidStorageAndKeepFractionalPitches() throws {
    #expect(MIDIPanelNoteRange(low: 72, high: 48) == nil)
    #expect(MIDIPanelNoteRange(low: -1, high: 127) == nil)
    #expect(MIDIPanelNoteRange(low: 0, high: 128) == nil)
    let range = try #require(MIDIPanelNoteRange(low: 60, high: 61))
    #expect(range.contains(60.125) && range.contains(61))
    #expect(!range.contains(59.99) && !range.contains(61.001))
    #expect(throws: DecodingError.self) {
        _ = try JSONDecoder().decode(MIDIPanelNoteRange.self, from: Data(#"{"low":100,"high":20}"#.utf8))
    }
}

@Test func nativePanelBendReturnsToLatestPhysicalWheelAndPedalsShareOwnership() {
    var controls = MIDIPanelControlState()
    let bend = SensorDestination(.pitchBend, channel: 3), sustain = SensorDestination(.sustain, channel: 3)
    let first = UUID(), second = UUID()
    #expect(controls.receive(.init(bend, value: 10000))?.value == 10000)
    #expect(controls.receive(.init(bend, value: 14000), owner: first)?.value == 14000)
    #expect(controls.receive(.init(bend, value: 11000)) == nil)
    #expect(controls.receive(.init(bend, value: 8192), owner: first)?.value == 11000)
    #expect(controls.receive(.init(sustain, value: 127))?.value == 127)
    _ = controls.receive(.init(sustain, value: 127), owner: first)
    _ = controls.receive(.init(sustain, value: 127), owner: second)
    #expect(controls.receive(.init(sustain, value: 0)) == nil)
    #expect(controls.release(first).isEmpty)
    #expect(controls.release(second) == [.init(sustain, value: 0)])
}

@Test func nativePanelCCResetUsesPanelDefaultsAndRestoresUnderlyingPhysicalValues() {
    var controls = MIDIPanelControlState()
    let cutoff = SensorDestination(.controlChange, channel: 0, number: 74)
    let pan = SensorDestination(.controlChange, channel: 0, number: 10)
    let owner = UUID()
    _ = controls.receive(.init(cutoff, value: 40), owner: owner)
    _ = controls.receive(.init(pan, value: 100), owner: owner)
    #expect(controls.release(owner).contains(.init(cutoff, value: 104)))
    #expect(controls.value(pan) == 64)
    _ = controls.receive(.init(cutoff, value: 30))
    _ = controls.receive(.init(cutoff, value: 90), owner: owner)
    _ = controls.receive(.init(cutoff, value: 50))
    #expect(controls.release(owner) == [.init(cutoff, value: 50)])
    #expect(!MIDIPanelControlState.admits(.init(.init(.note, number: 60), value: 127)))
    #expect(!MIDIPanelControlState.admits(.init(.init(.controlChange, number: 101), value: 0)))
    let physicalSelector = SensorCommand(.init(.controlChange, number: 101), value: 0)
    #expect(controls.receive(physicalSelector) == physicalSelector)
}

@Test func nativePanelWireAdmitsOnlySafeControlsOnItsFrozenChannel() {
    let channels: Set<Int> = [2]
    #expect(MIDIPanelWire.command([0xe2, 0, 64], channels: channels) == .init(.init(.pitchBend, channel: 2), value: 8192))
    #expect(MIDIPanelWire.command([0xb2, 74, 104], channels: channels) == .init(.init(.controlChange, channel: 2, number: 74), value: 104))
    #expect(MIDIPanelWire.command([0xb2, 64, 127], channels: channels) == .init(.init(.sustain, channel: 2), value: 127))
    for bytes in [[0xe1,0,64], [0xb2,120,0], [0xb2,101,0], [0xb2,64,32], [0x92,60,100], [0xf0,0,0], [0xb2,74,128], [0xe2,0]] {
        #expect(MIDIPanelWire.command(bytes, channels: channels) == nil)
    }
}

@Test func failedNativePanelCleanupKeepsItsExactNeutralForRetry() {
    var ledger = MIDIPanelOutputLedger()
    let cutoff = SensorDestination(.controlChange, channel: 2, number: 74)
    let bend = SensorDestination(.pitchBend, channel: 2)
    let cutoffSent = ledger.deliver(.init(cutoff, value: 20), neutral: 104, send: { _ in true })
    let bendSent = ledger.deliver(.init(bend, value: 15000), neutral: 8192, send: { _ in false })
    #expect(cutoffSent && !bendSent)
    var attempted: [SensorCommand] = []
    #expect(!ledger.releaseAll { attempted.append($0); return false })
    #expect(attempted.contains(.init(cutoff, value: 104)) && attempted.contains(.init(bend, value: 8192)))
    #expect(ledger.releaseAll { command in attempted.append(command); return true })
    #expect(ledger.isEmpty)
}
