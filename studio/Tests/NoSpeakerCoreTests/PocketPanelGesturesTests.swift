import Foundation
import Testing
import NoSpeakerCore

@Test func pairedPedalAndTwoNativePanelsReleaseIndependently() {
    var gestures = PocketPanelGestures()
    let down = SensorCommand(.init(.sustain, channel: 4), value: 127)
    let up = SensorCommand(down.destination, value: 0)
    let first = UUID(), second = UUID()
    #expect(gestures.receive(down, owner: first) == down)
    #expect(gestures.receive(down) == nil)
    #expect(gestures.receive(down, owner: second) == nil)
    #expect(gestures.receive(up, owner: first) == nil)
    #expect(gestures.receive(up) == nil)
    #expect(gestures.receive(up, owner: second) == up)
}

@Test func nativePanelBendReturnsToLatestPairedBendOnOriginalChannel() {
    var gestures = PocketPanelGestures()
    let owner = UUID(), target = SensorDestination(.pitchBend, channel: 4)
    func bend(_ value: Int) -> SensorCommand { .init(target, value: value) }
    #expect(gestures.receive(bend(4000)) == bend(4000))
    #expect(gestures.receive(bend(13000), owner: owner) == bend(13000))
    #expect(gestures.receive(bend(6320)) == nil)
    let other = SensorCommand(.init(.pitchBend, channel: 3), value: 1000)
    #expect(gestures.receive(other) == other)
    #expect(gestures.receive(bend(8192), owner: owner) == bend(6320))
    #expect(gestures.receive(bend(8192)) == bend(8192))
}
