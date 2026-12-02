import NoSpeakerCore

func frame(pressed: Bool) -> GamepadFrame {
    var buttons = Array(repeating: 0.0, count: GamepadFrame.buttons.count)
    if pressed { buttons[0] = 1 }
    return GamepadFrame(buttons: buttons, triggers: [0, 0], sticks: [0, 0, 0, 0])!
}

func hand(x: Double, y: Double, opening: Double) -> AirHandSample {
    AirHandSample(thumb: .init(x: x - opening * 0.3, y: y, confidence: 1),
                  index: .init(x: x, y: y, confidence: 1),
                  wrist: .init(x: 0.5, y: 0.2, confidence: 1),
                  middleBase: .init(x: 0.5, y: 0.4, confidence: 1))!
}

var isolated = 0, cameraMessages = 0
for channel in 0..<16 {
    let xboxNote = SensorDestination(.note, channel: channel, number: 67)
    let base = InstrumentPatch(routes: [.init(id: "xbox", source: .gamepad1, signal: .padA, destination: xboxNote)])
    do {
        _ = try AirInstrumentPreset.theremin.appending(to: base, channel: channel, note: 60)
        fatalError("Cross-player bend accepted")
    } catch ExpressivePresetError.targetConflict {}

    let spare = AirInstrumentPreset.unusedMelodicChannel(in: base)!
    precondition(spare != channel && spare != GMDrumPads.midiChannel)
    let cameraNote = SensorDestination(.note, channel: spare, number: 60)
    let safe = try AirInstrumentPreset.theremin.appending(to: base, channel: spare)
    var live = PhysicalPatchRuntime()
    try live.configure(safe)
    _ = live.receiveGamepad(source: .gamepad1, frame: frame(pressed: false), now: 1)
    let held = live.receiveGamepad(source: .gamepad1, frame: frame(pressed: true), now: 1.01)
    precondition(held == [.init(xboxNote, value: 100)])
    var air = live.receiveHand(hand(x: 0.4, y: 0.5, opening: 0.7), hostTime: 1.02, now: 1.02)
    air += live.receiveHand(hand(x: 0.5, y: 0.5, opening: 0.1), hostTime: 1.05, now: 1.05)
    air += live.receiveHand(hand(x: 0.8, y: 0.7, opening: 0.1), hostTime: 1.09, now: 1.09)
    air += live.receiveHand(nil, hostTime: 1.11, now: 1.11)
    precondition(air.contains(.init(cameraNote, value: 100)) && air.contains(.init(cameraNote, value: 0)))
    precondition(air.contains { $0.destination.kind == .pitchBend && $0.value != 8192 })
    precondition(air.contains { $0.destination.kind == .controlChange && $0.destination.number == 11 })
    precondition(air.allSatisfy { $0.destination.channel == spare })
    let released = live.receiveGamepad(source: .gamepad1, frame: frame(pressed: false), now: 1.12)
    precondition(released == [.init(xboxNote, value: 0)])
    isolated += 1
    cameraMessages += air.count
}
print("Passed \(isolated)/16 Xbox channels. \(cameraMessages) camera commands on separate melodic channels; every held Xbox note released on its original channel.")
