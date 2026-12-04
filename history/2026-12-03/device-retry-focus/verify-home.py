"""Compile the checked-out revision's Performance row against a recording session presenter."""
import pathlib, subprocess, sys, tempfile
rev=sys.argv[1]
def read(path):
    return subprocess.check_output(['git','show',rev+':studio/Sources/'+path],text=True)
s=read('NoSpeakerStudio/ContentView.swift')
ctrl=read('NoSpeakerStudio/StudioController.swift')
start=s.index('                        session("Instrument Builder"')
if 'let builderRecovery =' in s[:start].splitlines()[-1]:
    start=s.rfind('                        let builderRecovery',0,start)
row=s[start:s.index('                        session("Instrument Groups"',start)]
lines=[x.strip() for x in s.splitlines() if 'blockers.append' in x and ('recovery' in x.lower() or 'release' in x.lower()) and 'sequence' not in x.lower()]
props=[]
for name in ['workspaceRecoveryBlocked','customPadOrGroupRecoveryBlocked','stoppedBuilderKeyboardNeedsRelease','builderDeviceRecoveryNotice']:
    marker='    var '+name+':'
    if marker in ctrl:
        a=ctrl.index(marker)
        props.append(ctrl[a:ctrl.index('\n    }',a)+6])
with tempfile.TemporaryDirectory() as tmp:
    p=pathlib.Path(tmp)
    for name in ['StudioInterfaceDensity','EnsembleClock']:
        (p/(name+'.swift')).write_text(read('NoSpeakerCore/'+name+'.swift'))
    code="""
enum Page { case mapping }
class Probe {
    var patchRunning=false, note=false, clock=false, customPadBlocksOtherStarts=false
    var patchKeyboardGamepadSession: Int?
    var groupCleanupIDs=[Int](), groupDisposalCount=0, groupGamepadsRunning=false, groupRegisteredIDs=[Int]()
    var patchStatus="Builder status", stops=0, retries=0
    var builderOutputState: BuilderStopSequence.Result {
        .init(notesReleased: !note && patchKeyboardGamepadSession == nil, clockReleased: !clock)
    }
    func retryStoppedBuilderOutput() { retries += 1 }
    func stopInstrumentPatch() { stops += 1 }
    PROPS
}
var rows=0, owners=0, admission=0
for mask in 0..<64 {
    let studio=Probe()
    studio.patchRunning = mask & 1 != 0
    studio.note = mask & 2 != 0
    studio.clock = mask & 4 != 0
    studio.patchKeyboardGamepadSession = mask & 8 == 0 ? nil : 1
    studio.customPadBlocksOtherStarts = mask & 16 != 0
    let density: StudioInterfaceDensity = mask & 32 == 0 ? .basic : .pro
    let debt = !studio.patchRunning && mask & 14 != 0
    var blockers=[String]()
    BLOCKERS
    let keyboardBlocks = !studio.patchRunning && studio.patchKeyboardGamepadSession != nil
    if blockers.isEmpty == !(keyboardBlocks || studio.customPadBlocksOtherStarts) { admission += 1 }
    if blockers.contains("Builder keyboard Helper release") == keyboardBlocks &&
       blockers.contains("Custom Pad / group MIDI recovery") == studio.customPadBlocksOtherStarts { owners += 1 }
    func session(_ name:String, detail:String, symbol:String, active:Bool, recovery:String?=nil, page:Page, stop:(()->Void)?) {
        let visible = density.showsSession(active:active,needsAttention:recovery != nil)
        if visible && (active || recovery != nil) { stop?() }
        if visible == (density == .pro || studio.patchRunning || debt) && (recovery != nil) == debt &&
           studio.stops == (studio.patchRunning ? 1 : 0) && studio.retries == (debt ? 1 : 0) &&
           (!debt || detail == studio.builderDeviceRecoveryNotice) { rows += 1 }
    }
    ROW
}
print("Session rows and actions",rows,"/ 64; blocker attribution",owners,"/ 64; admission compatibility",admission,"/ 64")
""".replace('PROPS','\n'.join(props)).replace('BLOCKERS','\n'.join(lines)).replace('ROW',row)
    (p/'main.swift').write_text(code)
    subprocess.run(['swiftc',*p.glob('*.swift'),'-o',p/'replay'],check=True)
    subprocess.run([p/'replay'],check=True)
