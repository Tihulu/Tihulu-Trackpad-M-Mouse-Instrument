import Testing
@testable import NoSpeakerCore

@Test func tiltSimulatorRequiresExplicitArmAndDoesNotRearmAfterStop() {
    var gate = TiltSimulatorAdmission()
    let preview = gate.sample(ready: true)
    #expect(!preview)
    let refused = gate.arm(ready: false)
    #expect(!refused)
    let armed = gate.arm(ready: true)
    #expect(armed)
    let untouched = gate.stop()
    #expect(!untouched)
    _ = gate.arm(ready: true)
    let sent = gate.sample(ready: true)
    #expect(sent)
    let cleanup = gate.stop()
    #expect(cleanup)
    let late = gate.sample(ready: true)
    #expect(!late && !gate.armed)
    _ = gate.arm(ready: true)
    let failed = gate.sample(ready: false)
    #expect(!failed && !gate.armed)
}
