import Testing
@testable import NoSpeakerCore

@Test func tiltSimulatorRequiresExplicitArmAndNeverRearmsOnReadiness() {
    var gate = TiltSimulatorAdmission()
    let denied = gate.arm(outputReady:false)
    #expect(!denied)
    let idle = gate.admitMovement(outputReady:true)
    #expect(!idle)
    let armed = gate.arm(outputReady:true)
    #expect(armed && !gate.attempted)
    let unused = gate.retire()
    #expect(!unused)
    _ = gate.arm(outputReady:true)
    let sent = gate.admitMovement(outputReady:true)
    #expect(sent && gate.attempted)
    let neutral = gate.retire()
    #expect(neutral && !gate.armed)
    let late = gate.admitMovement(outputReady:true)
    #expect(!late)
}
@Test func tiltSimulatorLossAndManualTakeoverDiscardAdmission() {
    var gate = TiltSimulatorAdmission()
    _ = gate.arm(outputReady:true)
    _ = gate.admitMovement(outputReady:true)
    let lost = gate.admitMovement(outputReady:false)
    #expect(!lost && !gate.armed && !gate.attempted)
    let repeatStop = gate.retire()
    #expect(!repeatStop)
    let late = gate.admitMovement(outputReady:true)
    #expect(!late)
    _ = gate.arm(outputReady:true)
    _ = gate.admitMovement(outputReady:true)
    _ = gate.retire()
    let afterTakeover = gate.admitMovement(outputReady:true)
    #expect(!afterTakeover)
}
