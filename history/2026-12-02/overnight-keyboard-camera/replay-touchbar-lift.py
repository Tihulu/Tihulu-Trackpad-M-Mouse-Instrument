"""Replay checked-out Touch Bar gesture methods with synthetic contacts on Linux or macOS."""
from pathlib import Path
import subprocess
import sys
import tempfile

root = Path(sys.argv[1])
core = (root / "studio/Sources/NoSpeakerCore/TouchBarProfile.swift").read_text()
bridge = (root / "studio/Sources/NoSpeakerStudio/StudioTouchBarBridge.swift").read_text()
lift = core.split("public enum TouchBarLiftBehavior", 1)[1].split("public enum TouchBarSustainMode", 1)[0]
view = bridge.split("private final class DirectTouchBarControl", 1)[1]
methods = view[view.index("    override func touchesBegan"):view.index("    override func draw")]
methods = methods.replace("override func ", "func ")

shim = """
import Foundation
enum Zone { case pitchBend, sustain }
enum Phase { case began, moved, ended, cancelled }
enum Kind { case direct }
struct Touch {
    let identity: Int
    let point: NSPoint
    let type = Kind.direct
    func location(in target: Strip) -> NSPoint { point }
}
struct NSEvent {
    let touch: Touch
    func touches(matching phase: Phase, in target: Strip) -> [Touch] { [touch] }
}
final class Strip {
    let zone: Zone
    let liftBehavior: TouchBarLiftBehavior
    var bounds = NSRect(x: 0, y: 0, width: 100, height: 32)
    var gestureBounds = NSRect.zero
    var position = 0.5
    var identity: Int?
    var startX: Double = 0
    var lockTarget = false
    var onBegin: (() -> Bool)? = { true }
    var onValue: ((Double) -> Bool)?
    var onEnd: ((Bool, Bool) -> Void)?
    init(_ zone: Zone, _ behavior: TouchBarLiftBehavior) {
        self.zone = zone; self.liftBehavior = behavior
    }
    func ownedTouch(_ event: NSEvent, phase: Phase) -> Touch? {
        identity == event.touch.identity ? event.touch : nil
    }
    func isLockTarget(_ point: NSPoint) -> Bool { zone == .sustain && point.x >= 80 }
"""
checks = """
}
func point(_ x: Double, _ id: Int = 1) -> NSEvent {
    NSEvent(touch: Touch(identity: id, point: NSPoint(x: x, y: 16)))
}
var failures: [String] = []
func check(_ name: String, zone: Zone = .pitchBend, lift: TouchBarLiftBehavior = .keepLastValue,
           samples: [Double], cancelled: Bool = false, locked: Bool = false, play: (Strip) -> Void) {
    let strip = Strip(zone, lift)
    var wire: [Double] = [], ends: [[Bool]] = []
    strip.onValue = { wire.append($0); return true }
    strip.onEnd = { ends.append([$0, $1]) }
    strip.touchesBegan(with: point(20))
    play(strip)
    if samples != wire || [[cancelled, locked]] != ends { failures.append(name) }
}
check("keep final contact", samples: [0.2, 0.3, 0.8]) {
    $0.touchesMoved(with: point(30)); $0.touchesEnded(with: point(80))
}
check("fast slide without a moved callback", samples: [0.2, 0.8]) { $0.touchesEnded(with: point(80)) }
check("unchanged final contact", samples: [0.2, 0.5]) {
    $0.touchesMoved(with: point(50)); $0.touchesEnded(with: point(50))
}
check("outside end clamps", samples: [0.2, 1]) { $0.touchesEnded(with: point(120)) }
check("return has no terminal sweep", lift: .returnToNeutral, samples: [0.2]) { $0.touchesEnded(with: point(80)) }
check("cancel has no terminal sweep", samples: [0.2], cancelled: true) { $0.touchesCancelled(with: point(80)) }
check("geometry invalidation", samples: [0.2], cancelled: true) {
    $0.bounds.size.width = 120; $0.touchesEnded(with: point(80))
}
check("foreign end ignored", samples: [0.2, 0.8]) {
    $0.touchesEnded(with: point(90, 2)); $0.touchesEnded(with: point(80))
}
check("invalid location cancels", samples: [0.2], cancelled: true) { $0.touchesEnded(with: point(.nan)) }
check("right edge pedal lock", zone: .sustain, samples: [], locked: true) { $0.touchesEnded(with: point(95)) }
check("cancelled pedal cannot lock", zone: .sustain, samples: [], cancelled: true) {
    $0.touchesMoved(with: point(95)); $0.touchesCancelled(with: point(95))
}
print("Touch Bar contact replay: \\(11 - failures.count)/11 passed. Failures: \\(failures)")
exit(failures.isEmpty ? 0 : 1)
"""
with tempfile.TemporaryDirectory() as tmp:
    file = Path(tmp) / "main.swift"
    file.write_text("public enum TouchBarLiftBehavior" + lift + shim + methods + checks)
    sys.exit(subprocess.run(["swift", str(file)]).returncode)
