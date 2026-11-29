#if os(macOS)
import Testing
import NoSpeakerCore
@testable import NoSpeakerMac

@Test func frettedMPEBendRequiresExplicitCompatibleRoute() {
    var layout = StringSurfaceLayout()
    layout.mpeStringBend = true
    var config = TouchInstrumentConfiguration(trackpadInstrument: .guitar,
        trackpadOutput: .midiInstrument, stringLayout: layout)
    #expect(config.requestsMPEStringBend(for: .trackpad))
    #expect(config.permitsMPEStringBend(for: .trackpad))
    #expect(!config.permitsExpressiveStringMIDI(isMPE: false))
    #expect(config.permitsExpressiveStringMIDI(isMPE: true))
    #expect(!config.permitsSeparateDAWSurfaceChannels)
    config.trackpadOutput = .both
    #expect(config.permitsExpressiveStringMIDI(isMPE: true))
    #expect(!config.permitsExpressiveStringMIDI(isMPE: false))
    config.trackpadOutput = .midiInstrument
    config.trackpadInstrument = .fretlessStrings
    #expect(config.permitsExpressiveStringMIDI(isMPE: true))
    config.trackpadInstrument = .guitar
    config.stringLayout.fretDivision = .edo24
    #expect(config.permitsExpressiveStringMIDI(isMPE: true))
    config.stringLayout.fretDivision = nil
    config.stringLayout.localStringResponse = .init(range: 0)
    #expect(!config.permitsExpressiveStringMIDI(isMPE: true))
    config.trackpadOutput = .trackpadHaptic
    #expect(!config.requestsMPEStringBend(for: .trackpad))
    #expect(config.permitsExpressiveStringMIDI(isMPE: false))
}
#endif
