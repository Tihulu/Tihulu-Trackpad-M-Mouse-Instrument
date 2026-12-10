"""Replay the source-selected Gamepad retry on Linux or macOS with Swift 6."""
import pathlib
import subprocess
import sys
import tempfile

def source(ref, path):
    return subprocess.check_output(['git', 'show', f'{ref}:{path}'], text=True)

def body(text, anchor):
    start = text.index('{', text.index(anchor))
    depth = 1
    for i in range(start + 1, len(text)):
        depth += (text[i] == '{') - (text[i] == '}')
        if not depth:
            return text[start:i+1]
    raise ValueError(anchor)

def run(ref):
    folder = 'studio/Sources/NoSpeakerStudio/'
    ui = source(ref, folder + 'InstrumentBuilderView.swift')
    ctl = source(ref, folder + 'StudioController.swift')
    panel = body(ui, 'private func deviceConnectionPanel')
    quick = body(ui, 'private var gamepadQuickSetup')
    assert '.disabled(studio.groupGamepadsRunning)' in quick
    if 'builderDeviceRecoveryNotice' in body(panel, 'if setupDevice == .gamepad'):
        snippet = 'if let notice = studio.builderDeviceRecoveryNotice ' + body(panel, 'if let notice = studio.builderDeviceRecoveryNotice')
        gated = 'false'
    else:
        pos = quick.index('The previous Gamepad Helper')
        begin = quick.rindex('if studio.patchKeyboardGamepadSession != nil', 0, pos)
        snippet = quick[begin:quick.index('Text("1. Choose how to play")', pos)]
        gated = 'studio.group'
    swift = """
import Foundation
enum Style { case orange, caption }
struct Label {
    @discardableResult func foregroundStyle(_ x: Style) -> Label { self }
    @discardableResult func font(_ x: Style) -> Label { self }
    @discardableResult func accessibilityHint(_ x: String) -> Label { self }
}
@discardableResult func Text(_ text: String) -> Label { Label() }
final class Probe {
    var note = false, clock = false, group = false, patchRunning = false, fullStops = 0
    var patchKeyboardGamepadSession: Int?
    var patchStatus = ""
    var builderOutputState: BuilderStopSequence.Result {
        .init(notesReleased: !note && patchKeyboardGamepadSession == nil, clockReleased: !clock)
    }
    func releaseBuilderOutput() -> Bool { note = false; patchKeyboardGamepadSession = nil; return true }
    func clearEnsembleClockDebt() -> Bool { clock = false; return true }
    func stopInstrumentPatch() { fullStops += 1; group = false; _ = retryBuilderOutput() }
"""
    for signature in ['var builderDeviceRecoveryNotice: String?', 'private func retryBuilderOutput() -> BuilderStopSequence.Result', 'func retryStoppedBuilderOutput()']:
        swift += signature + ' ' + body(ctl, signature) + '\n'
    swift += """
}
var passed = 0
for mask in 0..<32 {
    let studio = Probe()
    studio.note = mask & 1 != 0
    studio.clock = mask & 2 != 0
    studio.patchKeyboardGamepadSession = mask & 4 == 0 ? nil : 1
    studio.group = mask & 8 != 0
    studio.patchRunning = mask & 16 != 0
    let originalGroup = studio.group
    var action: (() -> Void)?
    @discardableResult func Button(_ title: String, action callback: @escaping () -> Void) -> Label {
        action = callback
        return Label()
    }
    if !studio.patchRunning && !(GATED) {
        SNIPPET
    }
    let needsAction = mask & 7 != 0 && !studio.patchRunning
    let offered = action != nil
    action?()
    if offered == needsAction && studio.group == originalGroup && studio.fullStops == 0 &&
       (!needsAction || studio.builderDeviceRecoveryNotice == nil) { passed += 1 }
}
print("gamepad scoped recovery:", passed, "/ 32")
""".replace('GATED', gated).replace('SNIPPET', snippet)
    with tempfile.TemporaryDirectory() as tmp:
        tmp = pathlib.Path(tmp)
        (tmp/'main.swift').write_text(swift)
        (tmp/'clock.swift').write_text(source(ref, 'studio/Sources/NoSpeakerCore/EnsembleClock.swift'))
        subprocess.run(['swiftc', tmp/'clock.swift', tmp/'main.swift', '-o', tmp/'replay'], check=True)
        return subprocess.check_output([tmp/'replay'], text=True).strip()

if __name__ == '__main__':
    print(run(sys.argv[1]))
