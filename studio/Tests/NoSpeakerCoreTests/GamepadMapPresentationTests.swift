import Testing
@testable import NoSpeakerCore

struct GamepadMapPresentationTests {
    @Test func inspectorDefaultsToFirstMappedSlotAndEditsOnlyTheChosenPlayer() throws {
        let second = SensorMapping(id: "second", source: .gamepad2, signal: .padA, destination: .init(.note, channel: 1, number: 72))
        let fourth = SensorMapping(id: "fourth", source: .gamepad4, signal: .padA, destination: .init(.note, channel: 3, number: 60))
        let patch = InstrumentPatch(routes: [fourth, second])
        #expect(GamepadMapPresentation.initialSlot(in: InstrumentPatch(routes: [])) == .gamepad1)
        #expect(GamepadMapPresentation.initialSlot(in: patch) == .gamepad2)
        let edited = try GamepadMappingEditor.replace(in: patch, source: .gamepad4, signal: .padA,
                                                      destinations: [.init(.note, channel: 3, number: 67)])
        #expect(edited.routes.contains(second))
        #expect(GamepadMapPresentation.assignments(in: edited, source: .gamepad4)[.padA]?.detail == "G4 · MIDI 67 · Ch 4")
        #expect(GamepadMapPresentation.assignments(in: edited, source: .gamepad2)[.padA]?.detail == "C5 · MIDI 72 · Ch 2")
    }

    @Test func factoryKitNamesMatchActualNotes() throws {
        let patch = try #require(MusicianQuickStart.controllerDrums.patch())
        let map = GamepadMapPresentation.assignments(in: patch, source: .gamepad1)
        let expected: [(SensorSignal,String,Int)] = [
            (.padA,"Kick",36),(.padB,"Snare",38),(.padX,"Closed hi-hat",42),
            (.padY,"Open hi-hat",46),(.padLB,"Clap",39),(.padRB,"Mid tom",47),
            (.padUp,"Crash",49),(.padDown,"Ride",51)
        ]
        #expect(map.count == 8)
        for (signal,name,number) in expected {
            #expect(map[signal]?.compact == name)
            #expect(map[signal]?.detail == "\(name) · MIDI \(number) · Ch 10")
        }
        #expect(map[.padLSX] == nil)
        #expect(GamepadMapPresentation.assignments(in: patch, source: .gamepad2).isEmpty)
    }

    @Test func leadAndHelperShowMusicalLabels() throws {
        let lead = try #require(MusicianQuickStart.controllerLead.patch())
        let map = GamepadMapPresentation.assignments(in: lead, source: .gamepad1)
        #expect(map[.padA]?.compact == "C4")
        #expect(map[.padB]?.compact == "D4")
        #expect(map[.padX]?.compact == "E4")
        #expect(map[.padY]?.compact == "G4")
        #expect(map[.padLSX]?.compact == "Pitch bend")
        #expect(map[.padRSY]?.detail == "Filter · CC74 · Ch 4")
        #expect(map[.padRT]?.compact == "Sustain Hold")
        let helper = try #require(MusicianQuickStart.controllerHelper.patch(helperChannel: 5))
        let controls = GamepadMapPresentation.assignments(in: helper, source: .gamepad1)
        #expect(controls[.padLT]?.compact == "Filter")
        #expect(controls[.padRSY]?.compact == "Modulation")
        #expect(controls[.padRT]?.detail == "Sustain Hold · CC64 · Ch 6")
    }

    @Test func effectiveHelperChannelNeverChangesDrumLabelsOrDraft() throws {
        let patch = try #require(MusicianQuickStart.controllerDrumsHelper.patch(helperChannel: 4))
        let original = patch
        let attached = GamepadMapPresentation.assignments(in: patch, source: .gamepad1, helperChannel: 0)
        #expect(attached[.padA]?.detail == "Kick · MIDI 36 · Ch 10")
        #expect(attached[.padLSX]?.detail == "Pitch bend · Ch 1")
        #expect(attached[.padLT]?.detail == "Filter · CC74 · Ch 1")
        #expect(patch == original)
        let invalid = GamepadMapPresentation.assignments(in: patch, source: .gamepad1, helperChannel: 16)
        #expect(invalid[.padLT]?.detail == "Filter · CC74 · Ch 5")
    }

    @Test func layeredAndCustomAssignmentsKeepFullDetails() throws {
        let patch = InstrumentPatch(name: "Custom", routes: [
            .init(id:"a",source:.gamepad1,signal:.padA,destination:.init(.note,channel:0,number:60)),
            .init(id:"b",source:.gamepad1,signal:.padA,destination:.init(.note,channel:0,number:64)),
            .init(id:"c",source:.gamepad1,signal:.padB,destination:.init(.note,channel:2,number:36)),
            .init(id:"d",source:.gamepad1,signal:.padB,destination:.init(.controlChange,channel:2,number:11)),
            .init(id:"e",source:.gamepad2,signal:.padA,destination:.init(.note,channel:9,number:38))
        ])
        #expect(patch.isValid)
        let map = GamepadMapPresentation.assignments(in: patch, source: .gamepad1)
        #expect(map[.padA]?.compact == "2 notes")
        #expect(map[.padA]?.detail == "C4 · MIDI 60 · Ch 1\nE4 · MIDI 64 · Ch 1")
        #expect(map[.padB]?.compact == "2 targets")
        #expect(map[.padB]?.detail == "C2 · MIDI 36 · Ch 3\nExpression · CC11 · Ch 3")
        #expect(GamepadMapPresentation.assignments(in: patch, source: .gamepad2)[.padA]?.compact == "Snare")
        #expect(GamepadMapPresentation.assignments(in: patch, source: .phone).isEmpty)
    }

    @Test func customChangeRefreshesOnlySelectedControl() throws {
        let patch = try #require(MusicianQuickStart.controllerDuo.patch())
        let before1 = GamepadMapPresentation.assignments(in: patch, source: .gamepad1)
        let before2 = GamepadMapPresentation.assignments(in: patch, source: .gamepad2)
        let changed = try GamepadMappingEditor.replace(in: patch, source: .gamepad2, signal: .padA,
            destinations: [.init(.note,channel:9,number:51)])
        let after2 = GamepadMapPresentation.assignments(in: changed, source: .gamepad2)
        #expect(after2[.padA]?.compact == "Ride")
        #expect(after2[.padB] == before2[.padB])
        #expect(GamepadMapPresentation.assignments(in: changed, source: .gamepad1) == before1)
        let cleared = try GamepadMappingEditor.replace(in: changed, source: .gamepad2, signal: .padA, destinations: [])
        #expect(GamepadMapPresentation.assignments(in: cleared, source: .gamepad2)[.padA] == nil)
    }
}

@Test func physicalGamepadReadoutPreservesNegativeStickAndPressure() throws {
    let frame = try #require(GamepadFrame(buttons: [1] + Array(repeating: 0, count: 11),
                                          triggers: [0.4, 0], sticks: [-1, 0.75, 0, 0]))
    #expect(frame.active[.padLSX].map { GamepadMapPresentation.inputLabel(.padLSX, value: $0) } == "-100%")
    #expect(frame.active[.padLSY].map { GamepadMapPresentation.inputLabel(.padLSY, value: $0) } == "+75%")
    #expect(frame.active[.padLT].map { GamepadMapPresentation.inputLabel(.padLT, value: $0) } == "40%")
    #expect(frame.active[.padA].map { GamepadMapPresentation.inputLabel(.padA, value: $0) } == "Pressed")
    #expect(frame.active[.padRSX] == nil)
    #expect(GamepadMapPresentation.inputLabel(.padLT, value: .nan) == "Unavailable")
}
