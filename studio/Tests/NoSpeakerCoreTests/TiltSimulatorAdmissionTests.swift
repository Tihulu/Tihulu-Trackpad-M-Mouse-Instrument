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

@Test func tiltSimulatorDuplicateArmCannotDiscardAttemptOrCreateAnotherSession() {
    var gate = TiltSimulatorAdmission()
    let started = gate.arm(ready: true)
    #expect(started)
    let moved = gate.sample(ready: true)
    #expect(moved)
    let duplicate = gate.arm(ready: true)
    #expect(!duplicate)
    let cleanup = gate.stop()
    #expect(cleanup)
    let repeatStop = gate.stop()
    #expect(!repeatStop)
    let late = gate.sample(ready: true)
    #expect(!late)
}

@Test func tiltSimulatorDistinguishesRibbonReleaseFromNewInput() {
    var gate = TiltSimulatorAdmission()
    #expect(gate.manualControlAction(zone: .fretless, simulatedZone: .pitchBend,
                                     releaseOnly: true) == .forward)
    let armed = gate.arm(ready: true)
    #expect(armed)
    #expect(gate.manualControlAction(zone: .fretless, simulatedZone: .pitchBend,
                                     releaseOnly: true) == .forward)
    #expect(gate.armed && !gate.hasAttemptedOutput)
    let attempted = gate.sample(ready: true)
    #expect(attempted)
    #expect(gate.manualControlAction(zone: .fretless, simulatedZone: .pitchBend,
                                     releaseOnly: true) == .suppressRelease)
    #expect(gate.manualControlAction(zone: .pitchBend, simulatedZone: .pitchBend,
                                     releaseOnly: true) == .suppressRelease)
    #expect(gate.manualControlAction(zone: .expression, simulatedZone: .pitchBend,
                                     releaseOnly: true) == .forward)
    #expect(gate.manualControlAction(zone: .fretless, simulatedZone: .pitchBend,
                                     releaseOnly: false) == .takeOver)
    let cleanup = gate.stop()
    #expect(cleanup)
    #expect(!gate.hasAttemptedOutput)
}

@Test func tiltSimulatorProtectsSharedBendOnlyAfterAnOutputAttempt() {
    let bend = SensorDestination(.pitchBend, channel: 2)
    let expectedNeutral = LegacyContinuousOwners.Update(bend, value: 8192)
    var gate = TiltSimulatorAdmission()
    var owners = LegacyContinuousOwners()

    let armed = gate.arm(ready: true)
    #expect(armed)
    _ = owners.set(.touchBar, target: bend, value: .init(12_000, neutral: 8192))
    let idleRelease = owners.releaseTouchBar(preservingTilt: gate.hasAttemptedOutput ? bend : nil)
    #expect(idleRelease == [expectedNeutral])
    #expect(gate.armed)

    let attempted = gate.sample(ready: true)
    #expect(attempted)
    _ = owners.set(.touchBar, target: bend, value: .init(11_000, neutral: 8192))
    let activeRelease = owners.releaseTouchBar(preservingTilt: gate.hasAttemptedOutput ? bend : nil)
    #expect(activeRelease.isEmpty)
    #expect(owners.values(for: .touchBar)[bend]?.value == 11_000)
}
