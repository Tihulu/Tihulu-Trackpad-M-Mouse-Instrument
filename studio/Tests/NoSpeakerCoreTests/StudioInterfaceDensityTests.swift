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
    #expect(sections.first { $0.title == "Devices & Routing" }?.modes == [.mapping, .midi])
    #expect(sections.first { $0.title == "Play" }?.modes.contains(.xboxStudio) == true)
    #expect(sections.first { $0.title == "Play" }?.modes.contains(.cameraStudio) == true)
    #expect(sections.first { $0.title == "Music Theory" }?.modes == [.theory])
    #expect(StudioMode(rawValue: "Music Theory")?.navigationTitle == "Scales & Tuning")
    #expect(StudioMode(rawValue: "Mapping Lab")?.navigationTitle == "Play Setup")
    #expect(StudioMode(rawValue: "Touch Instrument") == .touch)
}
