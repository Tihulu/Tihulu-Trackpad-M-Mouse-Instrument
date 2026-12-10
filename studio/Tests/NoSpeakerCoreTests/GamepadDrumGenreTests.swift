import Testing
import NoSpeakerCore

private func genreFrame(_ held: Set<SensorSignal> = []) throws -> GamepadFrame {
    let buttons: [Double] = GamepadFrame.buttons.map { held.contains($0) ? 1 : 0 }
    let triggers: [Double] = GamepadFrame.triggers.map { held.contains($0) ? 1 : 0 }
    return try #require(GamepadFrame(buttons: buttons, triggers: triggers, sticks: [0,0,0,0]))
}

@Test func nativeDrumGenresPlayEveryMappedControlOnChannelTen() throws {
    let signals = Set(GamepadFrame.buttons + GamepadFrame.triggers)
    #expect(signals.count == 14)
    #expect(GamepadDrumGenre.all.count == 22)
    #expect(Set(GamepadDrumGenre.all.map(\.id)).count == GamepadDrumGenre.all.count)
    let rest = try genreFrame()
    for genre in GamepadDrumGenre.all {
        let patch = try #require(StudioInstrumentPreset.drums.patch(root: 42, channel: 4, drumGenre: genre))
        #expect(patch.isValid && PhysicalPatchRuntime.supports(patch) && GamepadHapticVoices.supports(patch))
        #expect(patch.routes.count == 14)
        #expect(Set(patch.routes.map(\.signal)) == signals)
        var runtime = PhysicalPatchRuntime()
        try runtime.configure(patch)
        var now = 1.0
        _ = runtime.receiveGamepad(source: .gamepad1, frame: rest, now: now)
        for route in patch.routes {
            #expect(route.source == .gamepad1)
            #expect(route.destination.kind == .note && route.destination.channel == 9)
            now += 0.01
            let down = runtime.receiveGamepad(source: .gamepad1, frame: try genreFrame([route.signal]), now: now)
            #expect(down == [.init(route.destination, value: 100)])
            now += 0.01
            let up = runtime.receiveGamepad(source: .gamepad1, frame: rest, now: now)
            #expect(up == [.init(route.destination, value: 0)])
        }
    }
}

@Test func nativeQuickKitPreservesTheExistingDefaultAndOtherInstruments() throws {
    let legacy = try #require(StudioInstrumentPreset.drums.patch(root: 60, channel: 0))
    #expect(legacy == MusicianQuickStart.controllerDrums.patch())
    #expect(legacy.routes.count == 8)
    #expect(GamepadDrumGenre.find("missing") == nil)
    let bossa = try #require(GamepadDrumGenre.find("bossa"))
    for preset in StudioInstrumentPreset.allCases where preset != .drums {
        let baseline = try #require(preset.patch(root: 64, channel: 2))
        var configured = try #require(preset.patch(root: 64, channel: 2, drumGenre: bossa))
        #expect(configured.routes.count == baseline.routes.count)
        // Camera and mobile presets assign new route UUIDs on every invocation.
        // Match their identities before comparing every musical setting.
        for index in 0..<min(configured.routes.count, baseline.routes.count) {
            configured.routes[index].id = baseline.routes[index].id
        }
        #expect(configured == baseline)
    }
    #expect(StudioInstrumentPreset.drums.patch(root: 128, channel: 0, drumGenre: bossa) == nil)
    #expect(StudioInstrumentPreset.drums.patch(root: 60, channel: 16, drumGenre: bossa) == nil)
}

@Test func nativeDarbukaUsesIndependentControlsWhenTwoStrokesShareAMIDINote() throws {
    let genre = try #require(GamepadDrumGenre.find("turkish"))
    let patch = try #require(StudioInstrumentPreset.drums.patch(root: 60, channel: 0, drumGenre: genre))
    let notes = Dictionary(uniqueKeysWithValues: patch.routes.map { ($0.signal, $0.destination.number) })
    #expect([notes[.padA], notes[.padB], notes[.padX], notes[.padY]] == [64,60,62,54])
    let note = SensorDestination(.note, channel: 9, number: 60)
    var runtime = PhysicalPatchRuntime()
    try runtime.configure(patch)
    let rest = try genreFrame(), tek = try genreFrame([.padB]), bongo = try genreFrame([.padRClick])
    let both = try genreFrame([.padB,.padRClick])
    #expect(runtime.receiveGamepad(source: .gamepad1, frame: tek, now: 1).isEmpty)
    _ = runtime.receiveGamepad(source: .gamepad1, frame: rest, now: 1.01)
    let onset = runtime.receiveGamepad(source: .gamepad1, frame: tek, now: 1.02)
    let overlap = runtime.receiveGamepad(source: .gamepad1, frame: both, now: 1.03)
    let releaseFirst = runtime.receiveGamepad(source: .gamepad1, frame: bongo, now: 1.04)
    let disconnect = runtime.releaseGamepad(.gamepad1)
    #expect(onset == [.init(note,value:100)])
    #expect(overlap.isEmpty && releaseFirst.isEmpty)
    #expect(disconnect == [.init(note,value:0)])
}
