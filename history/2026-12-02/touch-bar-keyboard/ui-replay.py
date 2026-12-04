"""Rehearse Studio's actual routing callbacks with an in-memory MIDI sink.

Usage: python3 ui-replay.py PRODUCT_CHECKOUT SWIFT_BUILD_BIN
The shared core must already be built. No AppKit, CoreMIDI or hardware opens.
"""
import pathlib
import subprocess
import sys
import tempfile

repo, binary = map(lambda value: pathlib.Path(value).resolve(), sys.argv[1:3])
source = repo / "studio/Sources"


def methods(path, names):
    text = path.read_text()
    result = []
    for name in names:
        start = text.index("func " + name + "(")
        params = text.index("(", start)
        nesting = 1
        for stop in range(params + 1, len(text)):
            nesting += (text[stop] == "(") - (text[stop] == ")")
            if nesting == 0:
                break
        brace = text.index("{", stop)
        depth = 1
        for end in range(brace + 1, len(text)):
            depth += (text[end] == "{") - (text[end] == "}")
            if depth == 0:
                result.append(text[start:end + 1])
                break
        else:
            raise ValueError(name)
    return "\n".join(result)


native = methods(source / "NoSpeakerMac/NativeKeyboardScaleHost.swift",
                 ["replaceAttachedControls", "setAttachedPedal", "setTouchBarControl",
                  "releaseTouchBarControls", "observeTermination", "removeTermination"])
studio = methods(source / "NoSpeakerStudio/StudioController.swift",
                 ["attachTouchBarToKeyboard", "disconnectTouchBarKeyboard", "releaseTouchBarPerformance",
                  "touchBarValue", "finishTouchBarControlGesture", "touchBarSustainGesture",
                  "setTouchBarSustain", "toggleTouchBarSustain"])
fixture = '''
import Foundation
import NoSpeakerCore
final class Trace {
    var values: [SensorCommand] = []
    func send(_ c: SensorCommand) -> Bool { values.append(c); return true }
}
final class NativeKeyboardScaleHost {
    static let shared = NativeKeyboardScaleHost()
    let output = Trace()
    var ingress: PhysicalKeyboardIngress?
    var binding: PhysicalKeyboardIngress.Binding?
    struct Route { var session: UUID }
    var performanceRoute: Route? { binding.map { Route(session: $0.generation) } }
    var sessionID: UUID? { binding?.generation }
    var terminations: [WorldLogicPerformanceOwner:(session: UUID, notify:(UUID)->Void)] = [:]
    var touchBarValues: [SensorDestination:LegacyContinuousOwners.Value] = [:]
    func arm(_ filter: PhysicalKeyboardScaleLock) -> UUID {
        let b = PhysicalKeyboardIngress.Binding(generation: UUID(), sourceID: 1, group: 0, channel: filter.channel)!
        binding = b
        ingress = PhysicalKeyboardIngress(binding: b, filter: filter, confirmedReleased: true)!
        return b.generation
    }
    func play(_ status: Int, _ key: Int, _ value: Int) {
        let b = binding!
        let w = UInt32(0x20000000 | ((status + b.channel) << 16) | (key << 8) | value)
        _ = ingress?.receive(word: w, from: b, send: output.send)
    }
    func finish(_ message: String) {
        let callbacks = terminations
        terminations.removeAll(); touchBarValues.removeAll()
        _ = ingress?.stop(send: output.send)
        ingress = nil; binding = nil
        for c in callbacks.values { c.notify(c.session) }
    }
''' + native + '''
}
final class OtherEndpoints {
    var outgoingFailureStatus: String? = nil
    var requiresManualDAWReset = false
    var pedalWrites = 0
    func releaseTouchBarControls(preservingTilt: SensorDestination?) {}
    func releaseTouchBarSustain() {}
    func setTouchBarSustain(_ active: Bool, channel: Int) { pedalWrites += 1 }
}
final class Bridge { func refreshSustainControl(active: Bool) {} }
final class Studio {
    var touchBarKeyboardSession: UUID?
    var uiInspection = false
    var touchBarKeyboardBlocker: String?
    var groupGamepadsRunning = false
    var touchBarOutputArmed = false
    var lastError: String?
    var touchBarSustainOn = false
    var touchBarSustainOwners = SustainSlideLock()
    var touchBarGestureEpoch = TouchBarGestureEpoch()
    var touchBarProfile = TouchBarProfile()
    var tiltSimulator = TiltSimulatorAdmission()
    var liveTiltManualHandoff = LiveTiltManualHandoff()
    var liveTiltIntendedPosition: Double? = nil
    var sampledTiltDestination: SensorDestination? = nil
    var midi: OtherEndpoints? = OtherEndpoints()
    var touchBarBridge: Bridge? = Bridge()
    var midiRunning = false
    var touchBarLocalState = TouchBarNoteState()
    var standaloneControls = 0
    func cancelStartupGreeting() {}
    func startMIDI() { midiRunning = true }
    func stopTiltSimulator(sendNeutral: Bool) {}
    func updateTouchBarHaptics() {}
    func installTouchBar(force: Bool) {}
    func resetTouchBarGestures() {
        touchBarGestureEpoch.invalidate(); touchBarSustainOwners.reset()
    }
    func releaseTouchBarNotes(keepTilt: Bool) { resetTouchBarGestures() }
    func deliverTouchBarCommands(_ values: [SensorCommand]) -> Bool { false }
    func sendTouchBarValue(_ zone: TouchBarZone, position: Double, releaseOnly: Bool) { standaloneControls += 1 }
''' + studio + '''
}
let host = NativeKeyboardScaleHost.shared
let preset = WorldTuningLibrary.preset(id: "tr.rast")!
var passes = 0
for channel in 0..<16 {
    for filter in [
        PhysicalKeyboardScaleLock(intervals: [0,4,7], root: 60, channel: channel)!,
        PhysicalKeyboardScaleLock(world: preset, root: 60, channel: channel, mode: .locked,
            centOverrides: [60:25], nativeLogicSustain: true)!,
        PhysicalKeyboardScaleLock(world: preset, root: 60, channel: channel, mode: .locked,
            centOverrides: [60:25], nativeMPEPerformance: true)!
    ] {
        let player = Studio()
        player.touchBarProfile.setLiftBehavior(.returnToNeutral, for: .pitchBend)
        player.touchBarProfile.setLiftBehavior(.keepLastValue, for: .vibrato)
        let old = host.arm(filter)
        player.attachTouchBarToKeyboard(session: old)
        precondition(player.touchBarKeyboardSession == old)
        let first = player.touchBarGestureEpoch.revision
        host.play(0x90, 60, 99); host.play(0xb0, 64, 93)
        let wheel = SensorDestination(.pitchBend)
        let master = filter.usesWorldMPE ? 0 : channel
        precondition(host.replaceAttachedControls(.helper, values: [wheel:.init(11500,neutral:8192)], session: old))
        player.touchBarValue(.pitchBend, normalized: 0.9)
        player.touchBarValue(.vibrato, normalized: 0.75)
        precondition(player.finishTouchBarControlGesture(.vibrato, revision: first) == nil)
        precondition(player.finishTouchBarControlGesture(.pitchBend, revision: first) == 0.5)
        precondition(host.output.values.last == .init(.init(.controlChange, channel:master, number:1), value:95))
        let afterMotion = host.output.values.count
        for _ in 0..<2048 { player.touchBarValue(.vibrato, normalized: 0.75) }
        precondition(host.output.values.count == afterMotion)
        player.touchBarSustainGesture(.begin, owner: .native, revision: first)
        player.touchBarSustainGesture(.end(lock: true), owner: .native, revision: first)
        player.touchBarSustainGesture(.begin, owner: .screen, revision: first)
        player.touchBarSustainGesture(.end(lock: false), owner: .screen, revision: first)
        precondition(player.touchBarSustainOn && player.touchBarSustainOwners.phase(.native) == .locked)
        player.releaseTouchBarPerformance()
        precondition(!player.touchBarSustainOn && host.ingress?.filter.heldInputNotes == [60])
        precondition(player.finishTouchBarControlGesture(.pitchBend, revision: first) == nil)
        precondition(host.output.values.last == .init(.init(.controlChange, channel:master, number:1), value:0))
        precondition(host.replaceAttachedControls(.helper, values: [:], session: old))
        precondition(host.output.values.last == .init(.init(.pitchBend, channel:master), value:8192))
        host.finish("old input gone")
        let fresh = host.arm(filter)
        let edge = host.output.values.count
        player.touchBarValue(.pitchBend, normalized: 1)
        player.touchBarSustainGesture(.begin, owner: .native, revision: player.touchBarGestureEpoch.revision)
        precondition(!player.touchBarSustainOn && host.output.values.count == edge)
        precondition(player.touchBarKeyboardSession == old && player.standaloneControls == 0 && !player.midiRunning)
        player.attachTouchBarToKeyboard(session: fresh)
        precondition(player.touchBarKeyboardSession == fresh)
        player.touchBarValue(.pitchBend, normalized: 1)
        precondition(host.output.values.last == .init(.init(.pitchBend, channel:master), value:16383))
        precondition(player.disconnectTouchBarKeyboard())
        precondition(host.output.values.last == .init(.init(.pitchBend, channel:master), value:8192))
        precondition(player.touchBarKeyboardSession == nil && player.standaloneControls == 0 && player.midi?.pedalWrites == 0)
        host.finish("finished")
        passes += 1
    }
}
print("Studio routing, physical/onscreen sustain, focus release, stale input and explicit rebind: \\(passes)/48")
'''
fixture += '\nprint("Unchanged vibrato samples: 98,304; duplicate MIDI writes: 0")\n'
with tempfile.TemporaryDirectory() as work:
    src = pathlib.Path(work) / "main.swift"
    exe = pathlib.Path(work) / "ui-replay"
    src.write_text(fixture)
    objects = sorted((binary / "NoSpeakerCore.build").glob("*.o"))
    subprocess.run(["swiftc", "-I", str(binary / "Modules"), str(src), *map(str, objects), "-o", str(exe)], check=True)
    subprocess.run([str(exe)], check=True)
