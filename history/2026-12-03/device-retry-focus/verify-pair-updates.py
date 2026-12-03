"""Swift replay of the production native button's update and coordinator bodies."""
import pathlib, subprocess, sys, tempfile
source=subprocess.check_output(['git','show',sys.argv[1]+':studio/Sources/NoSpeakerStudio/BuilderPairingAction.swift'],text=True)
a=source.index('    let recoveryNotice:')
b=source.index('    func makeNSView',a)
c=source.index('    func updateNSView',b)
d=source.index('    func sizeThatFits',c)
swift="""
import Foundation
final class NSButton {
    var title = "", help = "", isEnabled = true
    func setAccessibilityHelp(_ value: String) { help = value }
}
struct Context { var coordinator: BuilderPairingAction.Coordinator; var environment: Environment }
struct Environment { let isEnabled: Bool }
struct BuilderPairingAction {
""" + source[a:b].replace('@objc ', '') + source[c:d] + """
}
var retries = 0, pairings = 0, obsolete = 0
let old = BuilderPairingAction(recoveryNotice: nil, retry: {obsolete += 1}, pair: {obsolete += 1})
let context = Context(coordinator: old.makeCoordinator(), environment: Environment(isEnabled: true))
let button = NSButton()
for notice: String? in ["pedal release pending", "clock stop pending", nil] {
    let control = BuilderPairingAction(recoveryNotice: notice, retry: {retries += 1}, pair: {pairings += 1})
    control.updateNSView(button, context: context)
    precondition(button.title == (notice == nil ? "Set up browser pairing" : "Retry Builder output release"))
    precondition(button.isEnabled && (notice == nil || button.help == notice))
    context.coordinator.activate(button)
}
precondition(retries == 2 && pairings == 1 && obsolete == 0)
let disabled = Context(coordinator: context.coordinator, environment: Environment(isEnabled: false))
old.updateNSView(button, context: disabled)
precondition(!button.isEnabled)
print("3/3 state updates, 3/3 callback dispatches, disabled control respected")
"""
with tempfile.TemporaryDirectory() as tmp:
    path=pathlib.Path(tmp)/'main.swift'; path.write_text(swift)
    subprocess.run(['swift',path],check=True)
