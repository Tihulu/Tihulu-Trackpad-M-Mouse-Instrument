#if os(macOS)
import Testing
import NoSpeakerCore
@testable import NoSpeakerMac

@Test func localGlideRouteGateDoesNotAdmitMIDIOrInactiveSurfaces() {
    var layout = StringSurfaceLayout()
    layout.localStringBend = true
    layout.localStringGlide = true
    var config = TouchInstrumentConfiguration(surfaceSelection: .trackpad,
        trackpadInstrument: .guitar, magicMouseInstrument: .fretlessStrings,
        trackpadOutput: .trackpadHaptic, magicMouseOutput: .trackpadHaptic,
        stringLayout: layout)
    #expect(config.permitsLocalStringBend(for: .trackpad))
    #expect(!config.permitsLocalStringBend(for: .magicMouse))
    config.trackpadOutput = .both
    #expect(!config.permitsLocalStringBend(for: .trackpad))
    config.trackpadOutput = .midiInstrument
    #expect(!config.permitsLocalStringBend(for: .trackpad))
    config.surfaceSelection = .both
    #expect(config.permitsLocalStringBend(for: .magicMouse))
    config.magicMouseInstrument = .drums
    #expect(!config.permitsLocalStringBend(for: .magicMouse))
}
#endif
