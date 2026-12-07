import Foundation
import Testing
@testable import NoSpeakerCore

@Test func interfaceDensityNeverHidesActiveOrRecoverySessions() {
    for density in StudioInterfaceDensity.allCases {
        #expect(density.showsSession(active:true))
        #expect(density.showsSession(active:false,needsAttention:true))
        for override in [nil,false,true] as [Bool?] {
            #expect(density.showsCaptureControls(override:override,armed:true,captured:false))
            #expect(density.showsCaptureControls(override:override,armed:false,captured:true))
        }
    }
    #expect(!StudioInterfaceDensity.basic.showsSession(active:false))
    #expect(StudioInterfaceDensity.pro.showsSession(active:false))
    #expect(!StudioInterfaceDensity.basic.showsCaptureControls(override:nil,armed:false,captured:false))
    #expect(StudioInterfaceDensity.pro.showsCaptureControls(override:nil,armed:false,captured:false))
    #expect(StudioInterfaceDensity.basic.showsCaptureControls(override:true,armed:false,captured:false))
    #expect(!StudioInterfaceDensity.pro.showsCaptureControls(override:false,armed:false,captured:false))
}

@Test func captureSettingsStayMountedWhileRecordingDisarmsCapture() {
    for density in StudioInterfaceDensity.allCases {
        for override in [nil, false, true] as [Bool?] {
            #expect(density.showsCaptureControls(
                override: override, armed: false, captured: false, recording: true
            ))
        }
    }
    #expect(!StudioInterfaceDensity.basic.showsCaptureControls(
        override: nil, armed: false, captured: false, recording: false
    ))
}

@Test func navigationIncludesEveryModeOnceAndPreservesSavedModeNames() {
    let sections = StudioMode.navigationSections
    let destinations = sections.flatMap { $0.modes }
    #expect(destinations.count == Set(destinations).count)
    #expect(Set(destinations) == Set(StudioMode.allCases))
    #expect(sections.first { $0.title == "Workspace" }?.modes == [.performance, .macStudio])
    #expect(sections.first { $0.title == "Devices & Routing" }?.modes == [.mapping, .liveRoutes, .midi])
    #expect(sections.first { $0.title == "Play" }?.modes.contains(.xboxStudio) == true)
    #expect(sections.first { $0.title == "Play" }?.modes.contains(.cameraStudio) == true)
    #expect(sections.first { $0.title == "Music Theory" }?.modes == [.theory])
    #expect(StudioMode(rawValue: "Music Theory")?.navigationTitle == "Scales & Tuning")
    #expect(StudioMode(rawValue: "Mapping Lab")?.navigationTitle == "Play Setup")
    #expect(StudioMode(rawValue: "Touch Instrument") == .touch)
}

@Test func savedStudioDestinationsRemainDecodableAlongsideMacStudio() throws {
    // Stored documents contain the original mode identities, including renamed sidebar titles.
    let saved = Data(#"["Performance","Mapping Lab","Xbox Studio","Camera Studio","Chord Pads","Voice","Touch Instrument","Note Sequencer","Drum Sequencer","MIDI Helper","Touch Bar & Tilt","MIDI / Logic","Audio File","Trackpad Speaker","Diagnostics","About","Music Theory"]"#.utf8)
    let decoded = try JSONDecoder().decode([StudioMode].self, from: saved)
    #expect(decoded == [
        .performance, .mapping, .xboxStudio, .cameraStudio, .chords, .voice, .touch,
        .notes, .drums, .midiHelper, .touchBar, .midi, .audio, .speaker, .diagnostics,
        .about, .theory
    ])
    let newModes = try JSONDecoder().decode([StudioMode].self, from: Data(#"["Mac Studio","Live Routes"]"#.utf8))
    #expect(newModes == [.macStudio, .liveRoutes])
}

@Test func macStudioSectionsOpenTheExistingInstrumentEditors() {
    for source in MacHapticsSource.allCases {
        #expect(MacStudioSection.surfaces.editor(for: source) == .touch)
        #expect(MacStudioSection.midiHelper.editor(for: source) == .midiHelper)
        #expect(MacStudioSection.lidPedal.editor(for: source) == .touchBar)
        #expect(MacStudioSection.touchBar.editor(for: source) == .touchBar)
        #expect(MacStudioSection.stage.editor(for: source) == .macStudio)
    }
    #expect(MacStudioSection.haptics.editor(for: .midi) == .midi)
    #expect(MacStudioSection.haptics.editor(for: .audio) == .audio)
    #expect(MacStudioSection.haptics.editor(for: .voice) == .voice)
    #expect(MacStudioSection.haptics.editor(for: .speaker) == .speaker)
}
