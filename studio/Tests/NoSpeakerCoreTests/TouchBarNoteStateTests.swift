import Foundation
import Testing
@testable import NoSpeakerCore

@Test func touchBarLocalSharedNoteAndSustain() {
    var state = TouchBarNoteState()
    #expect(state.key(60, owner: .screenPiano, pressed: true, channel: 0, velocity: 100).count == 1)
    #expect(state.key(60, owner: .nativeRibbon, pressed: true, channel: 0, velocity: 100).isEmpty)
    #expect(state.key(60, owner: .screenPiano, pressed: false, channel: 0, velocity: 100).isEmpty)
    _ = state.setSustain(true, channel: 0, velocity: 100)
    #expect(state.key(60, owner: .nativeRibbon, pressed: false, channel: 0, velocity: 100).isEmpty)
    #expect(state.notes == [60])
    #expect(state.setSustain(false, channel: 0, velocity: 100) == [.init(.init(.note, number: 60), value: 0)])
    #expect(state.notes.isEmpty)
}

@Test func touchBarLocalBendExpressionAndReset() throws {
    var state = TouchBarNoteState()
    _ = state.key(60, owner: .screenRibbon, pressed: true, channel: 2, velocity: 100)
    state.setBend(0.75)
    state.setExpression(0.5)
    let frame = try #require(state.frame(velocity: 100))
    let hz = try MusicTheory.frequency(midi: 66)
    #expect(abs(frame.tones[0].frequencyHz - hz) < 0.001)
    #expect(abs(frame.level - 50.0 / 127) < 0.001)
    state.setBend(.nan)
    #expect(state.bend == 6)
    #expect(state.reset(channel: 2) == [.init(.init(.note, channel: 2, number: 60), value: 0)])
    #expect(state.frame(velocity: 100) == nil)
    #expect(state.expression == 1)
    #expect(state.bend == 0)
}

@Test(arguments: [TouchBarLiftBehavior.returnToNeutral, .keepLastValue], [false, true])
func fretlessLiftKeepsNoteOwnershipAndFullStopAlwaysResets(behavior: TouchBarLiftBehavior, sustained: Bool) {
    for owner in [TouchBarNoteOwner.nativeRibbon, .screenRibbon] {
        var profile = TouchBarProfile(zones: [.fretless])
        profile.setLiftBehavior(behavior, for: .fretless)
        var state = TouchBarNoteState()
        var ledger = TouchBarOutputLedger()
        var sent: [SensorCommand] = []
        let bend = SensorDestination(.pitchBend)
        let note = SensorDestination(.note, number: 60)
        func send(_ command: SensorCommand) -> Bool { sent.append(command); return true }
        for command in state.key(60, owner: owner, pressed: true, channel: 0, velocity: 100) {
            let delivered = ledger.deliver(command, send: send)
            #expect(delivered)
        }
        if sustained { _ = state.setSustain(true, channel: 0, velocity: 100) }
        state.setBend(0.75)
        let bent = SensorCommand(bend, value: ContinuousResponse.wireValue(0.75, target: bend))
        let bentDelivered = ledger.deliver(bent, send: send)
        #expect(bentDelivered)
        let lift = state.key(60, owner: owner, pressed: false, channel: 0, velocity: 100)
        #expect(lift == (sustained ? [] : [.init(note, value: 0)]))
        for command in lift {
            let delivered = ledger.deliver(command, send: send)
            #expect(delivered)
        }
        if let position = profile.releasePosition(for: .fretless) {
            state.setBend(position)
            let delivered = ledger.deliver(.init(bend, value: ContinuousResponse.wireValue(position, target: bend)), send: send)
            #expect(delivered)
        }
        #expect(state.notes == (sustained ? [60] : []))
        #expect(state.bend == (behavior == .keepLastValue ? 6 : 0))
        _ = state.reset(channel: 0)
        let stopped = ledger.releaseAll(send: send)
        #expect(stopped)
        #expect(state.notes.isEmpty && !state.sustain && state.bend == 0)
        #expect(ledger.isEmpty)
        #expect(sent.last(where: { $0.destination == bend }) == .init(bend, value: 8192))
        #expect(sent.last(where: { $0.destination == note }) == .init(note, value: 0))
    }
}

@Test func touchBarOutputProfileBackwardCompatibility() throws {
    var profile = TouchBarProfile()
    let data = try JSONEncoder().encode(profile)
    #expect(try JSONDecoder().decode(TouchBarProfile.self, from: data).effectiveOutput == .midi)
    profile.musicalOutput = .both
    #expect(try JSONDecoder().decode(TouchBarProfile.self, from: JSONEncoder().encode(profile)).effectiveOutput == .both)
}

@Test func touchBarLocalScopedReleaseKeepsOnlyTheSelectedTiltParameter() {
    let channel = 2
    let bend = SensorDestination(.pitchBend, channel: channel)
    let expression = SensorDestination(.controlChange, channel: channel, number: 11)
    for target in [bend, expression, .init(.pitchBend, channel: 3)] {
        var state = TouchBarNoteState()
        _ = state.key(60, owner: .nativeRibbon, pressed: true, channel: channel, velocity: 100)
        _ = state.setSustain(true, channel: channel, velocity: 100)
        _ = state.key(60, owner: .nativeRibbon, pressed: false, channel: channel, velocity: 100)
        state.setBend(0.75)
        state.setExpression(0.5)

        let released = state.reset(channel: channel, preservingTilt: target)
        #expect(released == [.init(.init(.note, channel: channel, number: 60), value: 0)])
        #expect(state.notes.isEmpty && !state.sustain)
        #expect(state.bend == (target == bend ? 6 : 0))
        #expect(state.expression == (target == expression ? 0.5 : 1))

        _ = state.reset(channel: channel)
        #expect(state.bend == 0 && state.expression == 1)
    }
}

@Test func touchBarReleaseClearsBarHandsAndKeepsIndependentNoteAndTilt() throws {
    var bar = TouchBarNoteState()
    var notes = LegacyNoteOwners<String>()
    let profile = TouchBarProfile(channel: 2, tiltTarget: .wah)
    let tilt = try #require(profile.tiltMIDIDestination)
    let bend = SensorDestination(.pitchBend, channel: 2)
    var controls = LegacyContinuousOwners()
    _ = controls.set(.touchBar, target: tilt, value: .init(64, neutral: 0))
    _ = controls.set(.touchBar, target: bend, value: .init(9000, neutral: 8192))

    _ = notes.press("trackpad", channel: 2, note: 60, velocity: 80)
    for (note, hand) in [(60, TouchBarNoteOwner.nativeRibbon), (64, .screenPiano)] {
        for command in bar.key(note, owner: hand, pressed: true, channel: 2, velocity: 100) {
            _ = notes.press("bar-\(note)", channel: command.destination.channel,
                            note: command.destination.number, velocity: command.value)
        }
    }
    let offs = bar.reset(channel: 2).flatMap { notes.release("bar-\($0.destination.number)") }
    #expect(offs == [.init(.init(.note, channel: 2, number: 64), value: 0)])
    let cleared = controls.releaseTouchBar(preservingTilt: tilt)
    #expect(cleared == [.init(bend, value: 8192)])
    #expect(controls.values(for: .touchBar) == [tilt: .init(64, neutral: 0)])
    #expect(bar.reset(channel: 2).isEmpty)
}

@Test func touchBarNativePianoRapidTapRearticulatesUnsharedPitch() {
    var state = TouchBarNoteState()
    let note = SensorDestination(.note, channel: 3, number: 60)
    let on = SensorCommand(note, value: 100)
    let off = SensorCommand(note, value: 0)
    let tap = state.nativeTap(60, channel: 3, velocity: 100)
    let repeatTap = state.nativeTap(60, channel: 3, velocity: 100)
    let release = state.key(60, owner: .nativePiano, pressed: false, channel: 3, velocity: 100)
    #expect(tap == [on])
    #expect(repeatTap == [off, on])
    #expect(release == [off])
}

@Test func touchBarNativePianoRapidTapPreservesSharedAndSustainedPitches() {
    var state = TouchBarNoteState()
    _ = state.key(60, owner: .screenPiano, pressed: true, channel: 3, velocity: 100)
    let joined = state.nativeTap(60, channel: 3, velocity: 100)
    let repeatedShared = state.nativeTap(60, channel: 3, velocity: 100)
    #expect(joined.isEmpty && repeatedShared.isEmpty)
    _ = state.key(60, owner: .screenPiano, pressed: false, channel: 3, velocity: 100)
    _ = state.setSustain(true, channel: 3, velocity: 100)
    let repeatedSustained = state.nativeTap(60, channel: 3, velocity: 100)
    let release = state.key(60, owner: .nativePiano, pressed: false, channel: 3, velocity: 100)
    #expect(repeatedSustained.isEmpty && release.isEmpty)
    #expect(state.notes == [60])
    let pedalUp = state.setSustain(false, channel: 3, velocity: 100)
    #expect(pedalUp == [.init(.init(.note, channel: 3, number: 60), value: 0)])
}

@Test func touchBarScreenPianoTapRearticulatesAndReleasesOnlyItsOwnInput() {
    var state = TouchBarNoteState()
    let note = SensorDestination(.note, channel: 3, number: 60)
    let on = SensorCommand(note, value: 100)
    let off = SensorCommand(note, value: 0)

    #expect(state.pianoTap(60, owner: .screenPianoTap, channel: 3, velocity: 100) == [on])
    #expect(state.pianoTap(60, owner: .screenPianoTap, channel: 3, velocity: 100) == [off, on])
    #expect(state.key(60, owner: .screenPiano, pressed: true, channel: 3, velocity: 100).isEmpty)
    #expect(state.nativeTap(60, channel: 3, velocity: 100).isEmpty)
    #expect(state.key(60, owner: .screenPianoTap, pressed: false, channel: 3, velocity: 100).isEmpty)
    #expect(state.key(60, owner: .nativePiano, pressed: false, channel: 3, velocity: 100).isEmpty)
    #expect(state.key(60, owner: .screenPiano, pressed: false, channel: 3, velocity: 100) == [off])
    #expect(state.notes.isEmpty)
}
